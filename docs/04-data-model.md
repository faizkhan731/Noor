# Noor — Data Model, Supabase Tables & RLS

Postgres 15 (Supabase). This document is the **source of truth**; migrations in
`supabase/migrations/` are generated from it and must not diverge.

---

## 0. Ten decisions that shape everything below

1. **`profiles` is identity; `scholars` is a role extension.** A person is a user first. `scholars.id`
   is both PK and FK to `profiles.id` (1:1). Deleting the profile cascades. This keeps auth, avatars and
   contact data in exactly one place and prevents the classic "two half-populated user tables" mess.

2. **Scholar titles are many-to-many, not a column.** A man is routinely _Hafiz + Qari + Imam_, and a
   Mufti is almost always also an Alim. Modelling this as `scholars.type` would be factually wrong and
   would force lossy filtering. → `scholar_titles`.

3. **Authorisation roles ≠ religious titles.** `user_roles.role ∈ (seeker, scholar, moderator, admin)`
   governs access. Hafiz/Mufti/Qari are _credentials_, never permissions. Conflating them is how
   directories accidentally grant a Mufti admin-shaped powers.

4. **Role lives in the JWT, not in a table read by RLS.** A custom access-token hook stamps
   `user_role` into the token. RLS policies read the claim. Policies that `SELECT` from `profiles`
   to check a role cause recursive-policy evaluation and a per-row query — this pattern avoids both.

5. **Every `auth.uid()` in a policy is wrapped as `(select auth.uid())`.** Postgres then treats it as an
   InitPlan — evaluated once per statement instead of once per row. On a 50k-row scan this is the
   difference between 8ms and 900ms. Non-negotiable, and linted for.

6. **Money is `bigint` minor units + ISO currency code.** Never `float`, never a bare number. Rates are
   ranges (`min`/`max`) because scholars think in "₹15,000–20,000 per month", not point values.

7. **Availability is rules, not materialised slots.** `availability_rules` (weekly recurring) +
   `availability_exceptions` (date overrides). Materialising 12 months of slots per scholar is millions
   of dead rows; slot resolution happens on read for the requested window only.

8. **Reviews are outcome-bound.** `reviews.booking_id` is `UNIQUE NOT NULL` and the insert policy
   re-verifies the booking is `completed` and owned by the reviewer. Fake reviews become structurally
   impossible, not merely discouraged.

9. **Denormalised aggregates are trigger-maintained.** `scholars.rating_avg`, `rating_count`,
   `completed_bookings`, `response_rate` are written by triggers so sorting a search never joins reviews.
   Correctness is enforced by a nightly reconciliation job, not by hope.

10. **Search is one `SECURITY DEFINER` RPC.** `search_scholars()` — because the filter set spans six
    tables and needs a ranking expression PostgREST cannot express. `maslak`/`madhhab` are accepted as
    filters and are provably absent from the ranking expression (TS-4), asserted by a test.

---

## 1. Extensions & enums

```sql
create extension if not exists "uuid-ossp";
create extension if not exists pg_trgm;      -- fuzzy name matching
create extension if not exists postgis;      -- radius search
create extension if not exists unaccent;

create type app_role            as enum ('seeker','scholar','moderator','admin');
create type scholar_title       as enum ('hafiz','qari','alim','maulana','mufti','imam','teacher');
create type gender_t            as enum ('male','female');
create type teaches_gender_t    as enum ('male','female','both');
create type teaching_mode       as enum ('online','offline','both');
create type listing_status      as enum ('draft','listed','unlisted','suspended');
create type verification_level  as enum ('unverified','email_verified','id_verified',
                                         'document_verified','institution_endorsed');
create type verification_status as enum ('pending','info_requested','approved','rejected','withdrawn');
create type document_type       as enum ('hifz_certificate','alim_certificate','ifta_certificate',
                                         'qirat_certificate','degree','govt_id','experience_letter','other');
create type booking_status      as enum ('pending','accepted','declined','confirmed','in_progress',
                                         'completed','cancelled','no_show','expired');
create type rate_period         as enum ('hour','session','day','month','event');
create type proficiency         as enum ('basic','conversational','fluent','native');
create type notification_kind   as enum ('booking_request','booking_update','message','review',
                                         'verification','system');
create type report_status       as enum ('open','actioned','dismissed','escalated');
```

## 2. Identity & authorisation

```sql
create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  full_name     text not null check (length(btrim(full_name)) between 2 and 120),
  display_name  text,
  avatar_url    text,
  gender        gender_t,
  date_of_birth date check (date_of_birth < current_date - interval '13 years'),
  phone         text,                       -- E.164; never exposed publicly (TS-1)
  phone_verified boolean not null default false,
  locale        text not null default 'en',
  timezone      text not null default 'Asia/Kolkata',
  onboarded_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role    app_role not null,
  granted_by uuid references public.profiles(id),
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);
```

`profiles` is created by a trigger on `auth.users` insert, so a row always exists before any FK needs it:

```sql
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, avatar_url, phone, phone_verified)
  values (new.id,
          coalesce(nullif(btrim(new.raw_user_meta_data->>'full_name'), ''),
                   nullif(btrim(new.raw_user_meta_data->>'name'), ''),
                   'New member'),          -- never the email local part or the phone (0041)
          new.raw_user_meta_data->>'avatar_url',
          nullif(btrim(coalesce(new.phone, '')), ''),
          new.phone_confirmed_at is not null);
  insert into public.user_roles (user_id, role) values (new.id, 'seeker');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
```

**The default name is never a contact detail.** It was `split_part(email,'@',1)` (0002) and, for a
phone signup, the phone number (0031). `full_name` is what `booking_counterparty_names()`,
`conversation_counterparties()` and the requests board return to the _other_ party, so that default
published the contact detail their return types were designed to make inexpressible. Migration 0041
replaces it with `'New member'` and repairs rows still carrying the phone, or the local part on
never-onboarded accounts.

**Scholar slugs** (`scholars.slug`, 0013/0041):

```sql
slugify_name(text) returns text                  -- the one slugifier, shared by everything below
generate_scholar_slug(p_full_name) returns text  -- unique; opaque 'scholar-xxxxxxxx' (letters) if empty
refresh_draft_slug() returns text                -- caller's own row, by auth.uid(); re-derives from
                                                 -- full_name only while status='draft' and
                                                 -- published_at is null; no-op afterwards
slug_exposes_contact(slug, user_id) returns bool -- no client EXECUTE: an oracle over auth.users
trigger scholars_slug_privacy                    -- BEFORE INSERT OR UPDATE OF slug: 23514 if the slug
                                                 -- has a 7+ digit run, the owner's phone digits, or
                                                 -- their email local part (unless the typed name
                                                 -- contains and extends it)
```

The wizard inserts the draft with an opaque slug and derives the readable one only after the
identity step has saved the typed name; the guard makes the old order — slug minted from the signup
default — impossible from any writer.

**Access-token hook** — puts the highest-privilege role into the JWT so RLS never queries a table:

```sql
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb language plpgsql stable set search_path = '' as $$
declare claims jsonb; top_role public.app_role;
begin
  select role into top_role from public.user_roles
   where user_id = (event->>'user_id')::uuid
   order by case role when 'admin' then 4 when 'moderator' then 3
                      when 'scholar' then 2 else 1 end desc
   limit 1;
  claims := coalesce(event->'claims','{}'::jsonb);
  claims := jsonb_set(claims,'{user_role}', to_jsonb(coalesce(top_role::text,'seeker')));
  return jsonb_set(event,'{claims}', claims);
end $$;
```

Helper predicates used by every policy below:

```sql
create or replace function public.jwt_role() returns public.app_role
language sql stable set search_path = '' as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true)::jsonb->>'user_role',''),
    'seeker')::public.app_role $$;

create or replace function public.is_staff() returns boolean
language sql stable set search_path = '' as $$
  select public.jwt_role() in ('moderator','admin') $$;

create or replace function public.is_admin() returns boolean
language sql stable set search_path = '' as $$
  select public.jwt_role() = 'admin' $$;
```

## 3. Reference data (public, read-only to clients)

```sql
create table public.countries (
  id serial primary key, iso2 char(2) unique not null, name text not null,
  slug text unique not null, phone_code text, currency char(3) not null default 'INR',
  is_active boolean not null default true
);

create table public.states (
  id serial primary key, country_id int not null references public.countries(id) on delete cascade,
  name text not null, slug text not null, is_active boolean not null default true,
  unique (country_id, slug)
);

create table public.cities (
  id serial primary key,
  state_id int not null references public.states(id) on delete cascade,
  country_id int not null references public.countries(id) on delete cascade,
  name text not null, slug text not null,
  location geography(Point,4326),
  population int,
  scholar_count int not null default 0,        -- trigger-maintained, powers "Popular cities"
  is_active boolean not null default true,
  unique (state_id, slug)
);
create index cities_location_gix on public.cities using gist (location);
create index cities_name_trgm    on public.cities using gin (name gin_trgm_ops);

create table public.languages (
  id serial primary key, code text unique not null, name text not null,
  native_name text, direction text not null default 'ltr'
);

create table public.services (
  id serial primary key, slug text unique not null, name text not null,
  description text, icon text, category text not null,
  involves_minors boolean not null default false,   -- drives TS-2 gating
  default_mode teaching_mode not null default 'both',
  sort_order int not null default 0, is_active boolean not null default true
);

create table public.institutions (
  id serial primary key, name text not null, slug text unique not null,
  city_id int references public.cities(id), kind text,   -- madrasa | jamia | darul_uloom | university
  is_verified boolean not null default false,            -- allow-list for faster adjudication
  website text
);
```

## 4. Scholars

```sql
create table public.scholars (
  id uuid primary key references public.profiles(id) on delete cascade,
  slug text unique not null,
  headline text check (length(headline) <= 140),
  bio text check (length(bio) <= 4000),
  years_experience smallint check (years_experience between 0 and 80),

  city_id int references public.cities(id),
  state_id int references public.states(id),
  country_id int references public.countries(id),
  location geography(Point,4326),

  can_relocate boolean not null default false,
  teaches_online boolean not null default false,
  teaches_offline boolean not null default true,
  travel_radius_km smallint,

  teaches_gender teaches_gender_t not null default 'both',   -- TS-3
  maslak text,            -- self-declared, filterable, NEVER ranked (TS-4)
  fiqh_madhhab text,      -- hanafi | shafii | maliki | hanbali | jafari | other

  salary_min_minor bigint check (salary_min_minor >= 0),
  salary_max_minor bigint check (salary_max_minor >= salary_min_minor),
  salary_currency char(3) not null default 'INR',
  salary_period rate_period not null default 'month',

  video_intro_url text,
  status listing_status not null default 'draft',
  verification_level verification_level not null default 'unverified',
  verified_at timestamptz,

  -- trigger-maintained aggregates
  rating_avg numeric(3,2) not null default 0,
  rating_count int not null default 0,
  completed_bookings int not null default 0,
  response_rate numeric(4,3),
  completion_score smallint not null default 0,     -- 0..100 profile completeness

  is_featured boolean not null default false,
  featured_until timestamptz,
  last_active_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  search_vector tsvector generated always as (
      setweight(to_tsvector('simple', coalesce(headline,'')), 'A') ||
      setweight(to_tsvector('simple', coalesce(bio,'')),      'C')
  ) stored
);

create index scholars_search_gix   on public.scholars using gin (search_vector);
create index scholars_location_gix on public.scholars using gist (location);
create index scholars_browse_ix    on public.scholars (status, verification_level, rating_avg desc)
  where status = 'listed';
create index scholars_city_ix      on public.scholars (city_id) where status = 'listed';

create table public.scholar_titles (
  scholar_id uuid references public.scholars(id) on delete cascade,
  title scholar_title not null,
  primary key (scholar_id, title)
);

create table public.scholar_languages (
  scholar_id uuid references public.scholars(id) on delete cascade,
  language_id int references public.languages(id) on delete cascade,
  level proficiency not null default 'fluent',
  primary key (scholar_id, language_id)
);

create table public.scholar_services (
  id uuid primary key default gen_random_uuid(),
  scholar_id uuid not null references public.scholars(id) on delete cascade,
  service_id int not null references public.services(id) on delete cascade,
  mode teaching_mode not null default 'both',
  rate_min_minor bigint, rate_max_minor bigint,
  rate_currency char(3) not null default 'INR',
  rate_period rate_period not null default 'hour',
  teaches_gender teaches_gender_t not null default 'both',
  notes text,
  is_active boolean not null default true,
  unique (scholar_id, service_id)
);

create table public.scholar_institutions (
  id uuid primary key default gen_random_uuid(),
  scholar_id uuid not null references public.scholars(id) on delete cascade,
  institution_id int references public.institutions(id),
  institution_name text not null,          -- free text when not yet in registry
  kind text,                               -- hifz | alimiyat | ifta | qirat | degree
  credential text,
  from_year smallint, to_year smallint,
  check (to_year is null or from_year is null or to_year >= from_year)
);

create table public.scholar_specializations (
  scholar_id uuid references public.scholars(id) on delete cascade,
  tag text not null,
  primary key (scholar_id, tag)
);
```

## 5. Verification (Sanad)

```sql
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  kind document_type not null,
  storage_path text not null,              -- PRIVATE bucket 'sanad-documents' (TS-6)
  file_name text, mime_type text, size_bytes int,
  issued_by text, issued_on date, expires_on date,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  scholar_id uuid not null references public.scholars(id) on delete cascade,
  requested_level verification_level not null default 'document_verified',
  status verification_status not null default 'pending',
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  decision_reason text,
  reason_code text,      -- illegible | mismatch | expired | unverifiable_institution | suspected_forgery
  reviewer_notes text,   -- staff-only, never exposed to the scholar
  constraint one_open_request_per_scholar
    exclude (scholar_id with =) where (status in ('pending','info_requested'))
);

create table public.verification_request_documents (
  request_id uuid references public.verification_requests(id) on delete cascade,
  document_id uuid references public.documents(id) on delete cascade,
  primary key (request_id, document_id)
);
```

The `exclude` constraint is deliberate: a scholar cannot spam the queue with parallel requests, and the
DB — not the action layer — is what guarantees it.

## 6. Availability

```sql
create table public.availability_rules (
  id uuid primary key default gen_random_uuid(),
  scholar_id uuid not null references public.scholars(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),   -- 0 = Sunday
  starts_at time not null,
  ends_at   time not null check (ends_at > starts_at),
  timezone text not null default 'Asia/Kolkata',
  mode teaching_mode not null default 'both',
  is_active boolean not null default true
);

create table public.availability_exceptions (
  id uuid primary key default gen_random_uuid(),
  scholar_id uuid not null references public.scholars(id) on delete cascade,
  on_date date not null,
  is_unavailable boolean not null default true,
  starts_at time, ends_at time, reason text,
  unique (scholar_id, on_date, starts_at)
);
```

## 7. Bookings

```sql
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference text unique not null default ('NR-' || upper(substr(md5(gen_random_uuid()::text),1,8))),
  seeker_id  uuid not null references public.profiles(id) on delete cascade,
  scholar_id uuid not null references public.scholars(id) on delete cascade,
  service_id int  not null references public.services(id),
  status booking_status not null default 'pending',
  mode teaching_mode not null default 'online',

  starts_on date, ends_on date,
  preferred_time time, timezone text not null default 'Asia/Kolkata',

  budget_min_minor bigint, budget_max_minor bigint,
  agreed_amount_minor bigint, currency char(3) not null default 'INR',
  rate_period rate_period,

  message text check (length(message) <= 2000),
  seeker_city_id int references public.cities(id),
  decline_reason text, cancel_reason text, cancelled_by uuid references public.profiles(id),

  contact_unlocked_at timestamptz,      -- set when status → accepted (TS-1)
  responded_at timestamptz,             -- powers response_rate + SLA nudges
  completed_at timestamptz,
  expires_at timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (seeker_id <> scholar_id)
);
create index bookings_scholar_ix on public.bookings (scholar_id, status, created_at desc);
create index bookings_seeker_ix  on public.bookings (seeker_id,  status, created_at desc);

create table public.booking_events (
  id bigserial primary key,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  from_status booking_status, to_status booking_status not null,
  note text, created_at timestamptz not null default now()
);
```

Transitions are enforced by a trigger, not by application code, so no client or action can produce an
illegal state:

```sql
create or replace function public.enforce_booking_transition()
returns trigger language plpgsql set search_path = '' as $$
declare allowed public.booking_status[];
begin
  if new.status = old.status then return new; end if;
  allowed := case old.status
    when 'pending'    then array['accepted','declined','cancelled','expired']::public.booking_status[]
    when 'accepted'   then array['confirmed','cancelled']::public.booking_status[]
    when 'confirmed'  then array['in_progress','completed','cancelled','no_show']::public.booking_status[]
    when 'in_progress'then array['completed','cancelled','no_show']::public.booking_status[]
    else array[]::public.booking_status[] end;
  if not (new.status = any(allowed)) then
    raise exception 'illegal booking transition % -> %', old.status, new.status using errcode='23514';
  end if;
  if new.status = 'accepted'  then new.contact_unlocked_at := now(); end if;
  if new.status in ('accepted','declined') and old.responded_at is null then new.responded_at := now(); end if;
  if new.status = 'completed' then new.completed_at := now(); end if;
  insert into public.booking_events(booking_id, actor_id, from_status, to_status)
  values (new.id, (select auth.uid()), old.status, new.status);
  return new;
end $$;
```

## 8. Reviews, messaging, notifications, moderation

```sql
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,  -- H1
  scholar_id uuid not null references public.scholars(id) on delete cascade,
  author_id  uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  knowledge smallint check (knowledge between 1 and 5),
  punctuality smallint check (punctuality between 1 and 5),
  communication smallint check (communication between 1 and 5),
  conduct smallint check (conduct between 1 and 5),
  title text, body text check (length(body) <= 2000),
  scholar_reply text, replied_at timestamptz,
  is_hidden boolean not null default false, hidden_reason text,
  created_at timestamptz not null default now()
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid unique references public.bookings(id) on delete cascade,
  last_message_at timestamptz, created_at timestamptz not null default now()
);
create table public.conversation_participants (
  conversation_id uuid references public.conversations(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  last_read_at timestamptz, primary key (conversation_id, user_id)
);
create table public.messages (
  id bigserial primary key,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (length(body) between 1 and 4000),
  redacted boolean not null default false,      -- I3: contact details stripped pre-acceptance
  created_at timestamptz not null default now()
);
create index messages_conv_ix on public.messages (conversation_id, created_at desc);

create table public.notifications (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind notification_kind not null,
  title text not null, body text, url text,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz, created_at timestamptz not null default now()
);
create index notifications_unread_ix on public.notifications (user_id, created_at desc)
  where read_at is null;

create table public.bookmarks (
  user_id uuid references public.profiles(id) on delete cascade,
  scholar_id uuid references public.scholars(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, scholar_id)
);

create table public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  label text,                                   -- ≤120 chars, not blank (0048)
  query jsonb not null,                         -- the search as URL params; an object, ≤2 KB (0048)
  notify boolean not null default true,
  last_notified_at timestamptz,                 -- the alert job's watermark
  created_at timestamptz not null default now()
);
-- 0048: unique (user_id, query) — the app stores the canonical form
--       (features/search/saved-query.ts), so equal searches are equal JSON;
--       at most 25 per user, by a BEFORE INSERT trigger under a per-user advisory lock.

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles(id) on delete set null,
  subject_type text not null,   -- scholar | review | message | booking | profile | request (0046)
  subject_id text not null,
  reason text not null, details text,
  is_safeguarding boolean not null default false,   -- UF-7: admin-only partition
  status report_status not null default 'open',
  handled_by uuid references public.profiles(id), handled_at timestamptz, resolution text,
  created_at timestamptz not null default now()
);

create table public.testimonials (
  id uuid primary key default gen_random_uuid(),
  author_name text not null, author_role text, author_city text, avatar_url text,
  quote text not null, rating smallint check (rating between 1 and 5),
  is_published boolean not null default false, sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id bigserial primary key,
  actor_id uuid references public.profiles(id),
  action text not null, subject_type text, subject_id text,
  before jsonb, after jsonb, ip inet, user_agent text,
  created_at timestamptz not null default now()
);

-- A sliding log (0047): one row per *allowed* hit; check_rate_limit() counts the
-- hits in the trailing window. `window_start` until 0047, when the limiter was a
-- clock-aligned fixed window that let a boundary burst through at twice the limit.
create table public.rate_limits (
  bucket text not null, identifier text not null,
  hit_at timestamptz not null,
  expires_at timestamptz not null,       -- hit_at + the window it was counted under; pruning only
  count int not null default 1,          -- >1 only for same-microsecond hits
  primary key (bucket, identifier, hit_at)
);
create index rate_limits_expiry_ix on public.rate_limits (expires_at);
```

## 9. Row Level Security

**Policy: RLS enabled on every table in `public`, deny-by-default, no `USING (true)` on any write.**
A CI test enumerates `pg_tables` in `public` and fails if any table lacks RLS or has zero policies.

```sql
alter table public.profiles              enable row level security;
alter table public.scholars              enable row level security;
alter table public.bookings              enable row level security;
-- … applied to all tables above
```

Representative policies (the full set lives in `supabase/migrations/0004_rls.sql`):

```sql
-- profiles: read = self OR staff (measured; not self-only). Write = self, plus a staff update path.
-- Public read is intentionally NOT granted, and the one select policy gains no third path — in
-- particular never a relationship-scoped one, since the row carries phone, date_of_birth and
-- address_line and "anyone I share a booking with" would release them before acceptance (TS-1).
-- Public profile data is exposed only through the scholars view, which excludes phone/email (TS-1).
create policy profiles_select_self on public.profiles
  for select to authenticated using ( id = (select auth.uid()) or public.is_staff() );
create policy profiles_update_self on public.profiles
  for update to authenticated using ( id = (select auth.uid()) )
  with check ( id = (select auth.uid()) );

-- scholars: anonymous may read only LISTED profiles.
create policy scholars_public_read on public.scholars
  for select to anon, authenticated
  using ( status = 'listed' or id = (select auth.uid()) or public.is_staff() );
create policy scholars_owner_write on public.scholars
  for update to authenticated using ( id = (select auth.uid()) )
  with check ( id = (select auth.uid()) );
create policy scholars_owner_insert on public.scholars
  for insert to authenticated with check ( id = (select auth.uid()) );

-- bookings: only the two parties (and staff) can see or act.
create policy bookings_party_read on public.bookings
  for select to authenticated
  using ( seeker_id = (select auth.uid()) or scholar_id = (select auth.uid()) or public.is_staff() );
create policy bookings_seeker_insert on public.bookings
  for insert to authenticated with check ( seeker_id = (select auth.uid()) );
create policy bookings_party_update on public.bookings
  for update to authenticated
  using ( seeker_id = (select auth.uid()) or scholar_id = (select auth.uid()) );

-- reviews: read published; write only from your own COMPLETED booking (H1 enforced in the DB).
create policy reviews_public_read on public.reviews
  for select to anon, authenticated using ( not is_hidden or public.is_staff() );
create policy reviews_insert_completed_booking on public.reviews
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and exists ( select 1 from public.bookings b
                  where b.id = booking_id
                    and b.seeker_id = (select auth.uid())
                    and b.status = 'completed' )
  );

-- documents: owner + staff only. Never anon. (TS-6)
create policy documents_owner_all on public.documents
  for all to authenticated
  using ( owner_id = (select auth.uid()) or public.is_staff() )
  with check ( owner_id = (select auth.uid()) );

-- messages: participants only.
create policy messages_participant_read on public.messages
  for select to authenticated using ( exists (
    select 1 from public.conversation_participants p
     where p.conversation_id = messages.conversation_id and p.user_id = (select auth.uid()) ) );

-- reports: safeguarding reports are visible to admin only, not moderators (UF-7).
create policy reports_staff_read on public.reports
  for select to authenticated
  using ( (public.is_staff() and not is_safeguarding) or public.is_admin()
          or reporter_id = (select auth.uid()) );

-- reference data: world-readable, service-role-writable only (no policy = no client write).
create policy ref_read_countries on public.countries for select to anon, authenticated using (true);
```

### 9.1 GRANT and RLS are two gates, and both are required

**This was shipped wrong once and is worth stating loudly.** Migration `0006` enabled RLS and wrote
every policy — and nothing was readable. `GRANT` decides whether a role may touch a table at all; RLS
then decides which rows it sees. Policies without grants produce a database where every public read
fails with `permission denied`, and the failure is invisible until something actually queries as `anon`.

`0010_grants.sql` grants **least privilege per table** rather than `GRANT ALL ON ALL TABLES`, because a
blanket grant silently extends to every table added later — including ones that must stay server-only.
There is deliberately **no `ALTER DEFAULT PRIVILEGES`**: a new table should be unreachable until someone
grants it explicitly and thinks about who should see it.

Two pgTAP assertions now keep the pair in step: every table with an `anon`/`authenticated` SELECT policy
must also grant SELECT to that role, and `audit_log` / `rate_limits` / `newsletter_subscribers` must
remain unreadable by any client role.

Policy expressions execute as the querying role, so `anon` needs `EXECUTE` on `is_staff()` and
`jwt_role()` — `scholars_public_read` calls them.

### 9.2 Indexing a timestamp by day

`bookings.created_at::date` **cannot be indexed**: the `timestamptz → date` cast reads the session
`TimeZone` GUC and is therefore only `STABLE`. The dedupe index uses a generated column instead:

```sql
created_on date generated always as (((created_at at time zone 'UTC')::date)) stored
```

Pinning the zone makes the expression immutable _and_ makes the dedupe window mean the same thing for
every user regardless of the timezone their session happens to be in.

### Storage buckets

| Bucket            | Public | Contents                     | Access                                         |
| ----------------- | ------ | ---------------------------- | ---------------------------------------------- |
| `avatars`         | ✅     | Profile photos               | Owner writes to `{uid}/…`; world reads         |
| `scholar-media`   | ✅     | Intro video posters, gallery | Owner writes to `{uid}/…`; world reads         |
| `sanad-documents` | ❌     | Certificates, ID             | Owner + staff only, always via signed URL ≤60s |

## 10. Search RPC

```sql
create or replace function public.search_scholars(
  p_query text default null,        p_city_id int default null,
  p_state_id int default null,      p_country_id int default null,
  p_titles public.scholar_title[] default null,
  p_service_ids int[] default null, p_language_ids int[] default null,
  p_min_experience int default null,p_verified_only boolean default false,
  p_online boolean default null,    p_offline boolean default null,
  p_teaches_gender public.teaches_gender_t default null,
  p_maslak text default null,       p_madhhab text default null,   -- filter only, never ranked
  p_salary_max_minor bigint default null,
  p_min_rating numeric default null,
  p_near geography default null,    p_radius_km int default null,
  p_sort text default 'relevance',  p_limit int default 24, p_offset int default 0
) returns table (
  id uuid, slug text, full_name text, avatar_url text, headline text,
  city_name text, state_name text, titles public.scholar_title[],
  years_experience smallint, rating_avg numeric, rating_count int,
  verification_level public.verification_level, teaches_online boolean, teaches_offline boolean,
  salary_min_minor bigint, salary_max_minor bigint, salary_currency char(3),
  salary_period public.rate_period, is_featured boolean, distance_km double precision,
  total_count bigint
) language sql stable security definer set search_path = '' as $$
  with base as (
    select s.*, p.full_name, p.avatar_url, c.name as city_name, st.name as state_name,
           case when p_near is not null
                then st_distance(s.location, p_near)/1000 end as distance_km
      from public.scholars s
      join public.profiles p on p.id = s.id
      left join public.cities c on c.id = s.city_id
      left join public.states st on st.id = s.state_id
     where s.status = 'listed'
       and (p_city_id    is null or s.city_id    = p_city_id)
       and (p_state_id   is null or s.state_id   = p_state_id)
       and (p_country_id is null or s.country_id = p_country_id)
       and (p_min_experience is null or s.years_experience >= p_min_experience)
       and (not p_verified_only or s.verification_level >= 'document_verified')
       and (p_online  is null or s.teaches_online  = p_online)
       and (p_offline is null or s.teaches_offline = p_offline)
       and (p_teaches_gender is null or s.teaches_gender in (p_teaches_gender,'both'))
       and (p_maslak  is null or s.maslak = p_maslak)
       and (p_madhhab is null or s.fiqh_madhhab = p_madhhab)
       and (p_min_rating is null or s.rating_avg >= p_min_rating)
       and (p_salary_max_minor is null or s.salary_min_minor is null
            or s.salary_min_minor <= p_salary_max_minor)
       and (p_near is null or p_radius_km is null
            or st_dwithin(s.location, p_near, p_radius_km * 1000))
       and (p_query is null or s.search_vector @@ plainto_tsquery('simple', p_query)
            or p.full_name ilike '%'||p_query||'%')
       and (p_titles is null or exists (select 1 from public.scholar_titles t
              where t.scholar_id = s.id and t.title = any(p_titles)))
       and (p_service_ids is null or exists (select 1 from public.scholar_services ss
              where ss.scholar_id = s.id and ss.service_id = any(p_service_ids) and ss.is_active))
       and (p_language_ids is null or exists (select 1 from public.scholar_languages sl
              where sl.scholar_id = s.id and sl.language_id = any(p_language_ids)))
  )
  select b.id, b.slug, b.full_name, b.avatar_url, b.headline, b.city_name, b.state_name,
         array(select t.title from public.scholar_titles t where t.scholar_id = b.id),
         b.years_experience, b.rating_avg, b.rating_count, b.verification_level,
         b.teaches_online, b.teaches_offline, b.salary_min_minor, b.salary_max_minor,
         b.salary_currency, b.salary_period, b.is_featured, b.distance_km,
         count(*) over () as total_count
    from base b
   order by
     -- RANKING EXPRESSION — maslak/madhhab deliberately absent (TS-4)
     case when p_sort = 'relevance' then
       (b.is_featured::int * 40)
       + (case b.verification_level when 'institution_endorsed' then 30
                                    when 'document_verified'    then 25
                                    when 'id_verified'          then 10 else 0 end)
       + least(b.rating_avg * 6, 30)
       + least(b.rating_count, 10)
       + (b.completion_score / 10.0)
       - least(extract(day from now() - coalesce(b.last_active_at, b.created_at)) / 10.0, 15)
     end desc nulls last,
     case when p_sort = 'rating'     then b.rating_avg end desc nulls last,
     case when p_sort = 'experience' then b.years_experience end desc nulls last,
     case when p_sort = 'recent'     then b.published_at end desc nulls last,
     case when p_sort = 'distance'   then b.distance_km end asc nulls last,
     b.id
   limit least(p_limit, 48) offset p_offset;
$$;

revoke all on function public.search_scholars from public;
grant execute on function public.search_scholars to anon, authenticated;
```

`security definer` here is safe and deliberate: the function hard-codes `status = 'listed'` and returns a
whitelisted column list that **cannot** include phone or email. It is the single public read path for
scholar data.

## 11. Aggregate triggers

```sql
create or replace function public.refresh_scholar_rating() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.scholars s set
    rating_avg = coalesce((select round(avg(rating)::numeric,2) from public.reviews r
                            where r.scholar_id = s.id and not r.is_hidden),0),
    rating_count = (select count(*) from public.reviews r
                     where r.scholar_id = s.id and not r.is_hidden)
  where s.id = coalesce(new.scholar_id, old.scholar_id);
  return null;
end $$;

create trigger reviews_aggregate after insert or update or delete on public.reviews
  for each row execute function public.refresh_scholar_rating();
```

`cities.scholar_count`, `scholars.completed_bookings` and `response_rate` follow the same shape. A nightly
`pg_cron` reconciliation recomputes all four from source and alerts on drift — trigger-maintained
counters are fast but must be auditable.

## 12. Scheduled decay (migration 0020)

Some state stops being true because time passed, not because anyone acted. Three jobs correct it,
all `security definer`, all granted to `service_role` only, and all driven by
`/api/cron/maintenance` (Vercel Cron, 02:00 daily — see `vercel.json`).

```sql
expiring_verifications(p_within_days int default 30)  -- staff read, gated on is_staff()
warn_expiring_documents(p_within_days int default 30) -- notice, before the badge goes
expire_stale_verifications()                          -- the downgrade itself
expire_stale_bookings()                               -- pending → expired, with a notification
```

**Why verification decays at all.** A `document_verified` badge asserts "we checked these
certificates". A government ID from three years ago no longer supports that claim, and a badge that
keeps asserting it is precisely the dishonesty PRD TS-8 forbids. So the badge is not permanent state.

Three rules, each load-bearing:

1. **Only documents with a non-null `expires_on` are considered.** The column is nullable because a
   hifz certificate does not expire. NULL means "no expiry" — never "unknown".
2. **One lapsed document makes the whole verification stale.** The badge claims the set was checked;
   if part of the set has lapsed the claim overstates. The alternative keeps a lapsed ID behind a
   badge that reads as current.
3. **The downgrade lands on `email_verified`, not `unverified`.** Their email really was confirmed.

Only the **latest approved** `verification_requests` row describes the current badge, so the join
filters on `max(reviewed_at)`; an older approval's documents must not be able to expire a badge that
a newer approval already replaced.

**TS-2 re-applies itself.** `search_scholars()` withholds services flagged `involves_minors` from
scholars below `document_verified`, so a downgrade removes those listings with no code in 0020 aware
that the rule exists. `supabase/tests/document_expiry.test.sql` asserts exactly that coupling,
because it is the kind of thing a later refactor would break silently.

**Ordering matters in the cron route:** warn, then expire. Reversed, a scholar whose document lapsed
today is downgraded first and warned second, which reads as a threat after the fact.

The route **fails closed** when `CRON_SECRET` is unset — an unconfigured cron endpoint that runs
anyway is an unauthenticated privileged write endpoint.

## 13. Recurring engagements (migration 0023)

```sql
alter table public.bookings
  add column recurs_weekly_on smallint[],   -- 0 = Sunday .. 6 = Saturday
  add column recurs_until     date;
```

Most of what this marketplace arranges repeats: a hifz class on Tuesday and Thursday evenings, Tarawih
every night of Ramadan. Before this, a booking could only say "starting around the 3rd", which pushed the
real schedule into chat where nothing could be exported or held to.

**A pattern on the booking, not a series of rows.** No occurrence table, no generated sessions, no
exception model, no horizon-extending job. The same reasoning already governs `availability_rules`:
rules, not slots. The pattern maps one-to-one onto an iCalendar `RRULE`, which is deliberate — a
recurrence model richer than RRULE would describe agreements we could not hand to a calendar.

Constraints, all in the database because the action layer is not the boundary:

| rule                        | why                                                                                                       |
| --------------------------- | --------------------------------------------------------------------------------------------------------- |
| weekdays within 0–6         | `BYDAY` has seven values                                                                                  |
| no duplicate weekdays       | `BYDAY=TU,TU` is not a schedule; a UI bug producing it would be invisible until someone opened the `.ics` |
| non-empty when present      | NULL means one-off. An empty array means "repeats on no days", which is a bug                             |
| requires `starts_on`        | nothing to recur from otherwise                                                                           |
| `recurs_until >= starts_on` | a pattern cannot end before it begins                                                                     |

**`cardinality()`, not `array_length()`.** `array_length('{}', 1)` returns NULL, and a NULL inside a
CHECK constraint reads as _satisfied_ — so the first version of this constraint let an empty array
straight through. The pgTAP test caught it. The distinctness test needs `unnest`, hence a subquery,
which a CHECK may not contain; it lives in `public.smallints_are_distinct(smallint[])`, immutable and
safe because it reads only its argument.

## 14. Transactional email, via an outbox (migration 0025)

```sql
alter table public.profiles add column email_notifications boolean not null default true;

create table public.email_outbox (
  id, notification_id, user_id, kind, subject, body, url,
  status text check (status in ('pending','sending','sent','failed')),
  attempts int, last_error text, send_after timestamptz, sent_at timestamptz
);

queue_notification_email()          -- AFTER INSERT trigger on notifications
claim_email_batch(p_limit int)      -- FOR UPDATE SKIP LOCKED; service_role only
mark_email_sent(id) / mark_email_failed(id, err) / mark_email_abandoned(id, err)
```

**Why an outbox rather than sending from the action.** Three shapes were available: send inline from
each of the seven call sites that create notifications (network I/O inside a request — a slow Resend
response slows the booking, a failed one has to be swallowed or it fails the booking); send from a
trigger with `pg_net` (network calls inside a transaction, failures invisible and untestable); or
commit a row alongside the notification and drain it out of band.

The third wins on every axis that matters: the email cannot be lost because it is committed in the
same transaction as the notification that caused it; the request path never waits on a third party;
failures are retryable with a record of why; and the whole thing is testable in pgTAP with no
network. It also collapses seven call sites into one trigger, so a new notification kind gets email
without anyone remembering to add it.

**`FOR UPDATE SKIP LOCKED`** in `claim_email_batch` is what makes the drain safe to run
concurrently — two overlapping cron invocations divide the queue instead of both sending the same
mail. `attempts` increments on claim, not on failure, so a process that dies mid-send cannot retry
forever.

**Never queued:** recipients who turned email off, suspended accounts, and erased ones. The last
matters most — an erased account's address is `@deleted.invalid` (0024), and repeatedly sending to a
bouncing address is how a sending domain loses its reputation for everybody else. `claim_email_batch`
re-checks at drain time too, since an erasure can happen between queueing and sending.

**`message` is rate-limited to one email per recipient per 30 minutes.** A conversation is a burst of
notifications; emailing each one turns a useful signal into a reason to filter us into a folder. The
in-app notification still fires for every message — only the email is throttled.

**Backoff** is `4^attempts × 15s`, abandoning after five tries. Beyond that the address is probably
wrong rather than the service briefly down, and retrying a bad address is actively harmful.

**Three schedules** (`vercel.json`): `/api/cron/maintenance` daily at 02:00, `/api/cron/email` every
five minutes, and `/api/cron/saved-searches` daily at 03:00 (saved-search alerts; they queue email
through this same trigger). "Someone enquired about your services" is worth minutes; a notification email that
arrives the next morning has already failed at its job. The five-minute schedule needs a Vercel plan
that permits sub-daily crons.

---

## 15. The requests board (migration 0032)

Until M9 demand only ever travelled one way: a seeker found a scholar and sent an enquiry
(`bookings`). This adds the other direction — a seeker posts what they need, matching scholars are
notified, and they pitch.

### 15.1 Why not a nullable `bookings.scholar_id`

`bookings.scholar_id` is `NOT NULL` and carries a nine-state machine, the contact-unlock timestamp,
review eligibility and the `response_rate` aggregate. Making it nullable so a row could exist before
a scholar did would mean every one of those invariants had to start asking "…but is there a scholar
yet?", and the first one that forgot would be a hole in the trust rail.

A request is a different noun with a different lifecycle. It gets its own table, and it turns _into_
a booking through the existing door when a seeker decides to hire — so the trust rail keeps exactly
one entrance.

### 15.2 Tables

| Table                  | Purpose                                                                 |
| ---------------------- | ----------------------------------------------------------------------- |
| `requests`             | What a seeker needs. Owner-read only; scholars never touch it.          |
| `request_services`     | Which catalogue services a request is asking for. FK, not a slug array. |
| `request_applications` | A scholar's pitch. One per scholar per request, enforced by UNIQUE.     |

`conversations` gains a nullable `application_id`, and a
`check (num_nonnulls(booking_id, application_id) = 1)` — a conversation belongs to exactly one
subject, asserted rather than assumed.

`request_services` is a child table rather than `text[]` of slugs for the ordinary reason: a slug
array cannot be foreign keyed, so a service renamed or retired next year would leave requests
pointing at nothing and the board would silently stop matching them.

### 15.3 What a scholar may see

**Nothing on `requests` is readable by a scholar.** RLS restricts the table to its owner and to
staff. The board is reached only through two `security definer` functions whose return type — the
`request_card` composite — **cannot express** a seeker id, a phone number, an email or a street
address:

- `browse_requests(q, city, state, services, mode, times, audience, limit, offset)`
- `request_detail(id)`

This is the pattern from `search_scholars()`, `scholar_public_profile()` and
`booking_counterparty_names()` (0029), for the reason given there: a policy you widened is a leak; a
column you never returned cannot become one. `supabase/tests/requests_board.test.sql` asserts the
composite's column names match no contact-bearing pattern, and that `anon` can execute neither
function — an unauthenticated board would be a scrapeable directory of families looking for teachers
for their children.

`browse_requests` is `language plpgsql` for the reason in §10 and migration 0022: a `security
definer` SQL function is never inlined, so it is planned once with its arguments as placeholders, and
this one has eight `($n is null or …)` predicates.

### 15.4 Guards that live in the database

| Guard                          | Mechanism                                           | Why not the action layer                                                                                                  |
| ------------------------------ | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Contact details in `notes`     | `BEFORE INSERT/UPDATE` → `redact_contact_details()` | A request is broadcast to every scholar; there is no counterparty to unlock with, so this is unconditional and permanent. |
| Contact details in `pitch`     | Same trigger                                        | PRD TS-1 puts release behind an _accepted booking_, not behind a pitch.                                                   |
| Children's requests need Sanad | `enforce_application_safeguarding()`                | PRD TS-2. Holds for a direct PostgREST insert too.                                                                        |
| Applying to a closed request   | Same trigger                                        | The board and the submit are seconds apart, and requests close in between.                                                |
| Applying to your own request   | `enforce_application_not_self()`                    | Keeps `application_count` meaningful.                                                                                     |
| Who may edit what              | `protect_application_content()`                     | RLS restricts rows, not columns. A seeker moves the status; only the applicant edits the pitch or withdraws.              |

### 15.5 Fan-out is capped, visibly

`notify_matching_scholars()` fires on the transition **into** `open` — not on insert, because the
composer writes the request as `paused`, attaches its services, then opens it, and matching reads
`request_services`. It notifies at most **40** scholars, ordered by verification, then rating, then
completeness. An uncapped notify is a write storm and a spam complaint; the other matches still find
the request on the board. The cap is asserted by the pgTAP test rather than left as a comment.

### 15.6 Fields the registration forms needed (migration 0033)

| Column                                              | Table      | Visibility                                                                                     |
| --------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------- |
| `address_line`, `city_id`, `state_id`, `country_id` | `profiles` | **Private.** Self-read only, returned by no public function.                                   |
| `does_imamat`                                       | `scholars` | Public, filterable. An _offer_, distinct from holding the `imam` title, which is a credential. |
| `available_times`                                   | `scholars` | Public, filterable. Coarse buckets; `availability_rules` stays the precise weekday grid.       |
| `highest_qualification`                             | `scholars` | Public. Free text — "Fazilat with takhassus in hadith" does not fit an enum.                   |

The address is on `profiles` and not on `scholars` for a specific reason: `scholars_public_read`
grants `anon` SELECT on that table for any listed row, so a column added there is a column published
to the internet. The RLS policy does not know the difference between a headline and a home address.

`compute_completion_score()` now credits the availability band for **either** form — the weekday grid
or the coarse buckets — because a scholar on a phone should not have to build a timetable to publish.

### 15.7 Reporting a request, and taking one down (migration 0046)

```sql
requests.removed_at timestamptz                  -- set and cleared by moderate_request() only
moderate_request(p_request_id, p_remove, p_reason, p_report_id) returns timestamptz
my_application_requests() returns table (…, removed boolean)   -- gains `removed`
```

A request is broadcast to every matching teacher — the widest audience any user-written text has here
— and until 0046 it was the one thing nobody could report and staff could not remove:
`reports.subject_type` did not list it, and `requests_owner_all` lets staff SELECT but its WITH CHECK
is owner-only, so a staff UPDATE fails. `request` is now a reportable subject, and a takedown is a
`security definer` function rather than a widened policy.

**A takedown is `removed_at`, orthogonal to `status`.** Folding it into `request_status` would have
made restore lossy (open? paused? expired?) and every status check in the seeker's own UI conditional
on a moderator. What it does, all in the database:

| Effect                                  | Where                                                                                                                                                                            |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gone from the board and the detail      | `browse_requests()`, `request_detail()`                                                                                                                                          |
| No new application                      | `enforce_application_safeguarding()` → 23514, the same "no longer open" as a closed request                                                                                      |
| Not fanned out if the owner re-opens it | `notify_matching_scholars()`                                                                                                                                                     |
| Only moderation can move it             | `protect_request_moderation()` — the owner has UPDATE on the row, and RLS restricts rows, not columns; the function sets a transaction-local flag nothing a client can call sets |

`moderate_request()` is staff-only (checked inside, first); a takedown requires a reason of three or
more characters, or a report whose category becomes the reason; a report must be about **this**
request, and a safeguarding one is admin-only exactly as in `resolve_report()`; an admin's takedown is
reversed only by an admin (the moderator is told it is above their level, not why). It is idempotent —
re-asserting the current state writes nothing — and in one transaction it writes `request.remove` /
`request.restore` under subject `request` with `before {removed, status}` → `after {removed, reason,
report_id?}`, tells the owner in neutral words, and on removal tells every applicant whose reply is
`sent` or `shortlisted` that the request is no longer available. Their applications are left exactly as
they were, so a restore loses nothing.

**The reason is not on the row.** The owner reads every column of their own request; a moderator's
note is not something to hand the person it is about, and a reason copied from a safeguarding report
would leak the partition to the very person reported. It lives in the audit row, which §17.2
partitions. The owner's dashboard says the request was taken off the board, that existing replies
are kept, and how to contest it.

Covered by `supabase/tests/request_moderation.test.sql` (49 assertions), including a positive control
for the fan-out so "not fanned out" cannot pass vacuously.

---

## 16. Contact messages (migration 0035)

```sql
create table public.contact_messages (
  id, topic text check (topic in ('support','safeguarding','verification','press')),
  name, email, message,
  ip_hash text,        -- salted hash, never the address (§5)
  user_agent text,
  status public.report_status not null default 'open',
  handled_by, handled_at, resolution, created_at
);

notify_staff_of_contact_message()   -- AFTER INSERT trigger → notifications → email (§14)
```

C11 is a **P0** feature from M1 and was the last inbound channel with no storage behind it. The form
at `/contact` rendered, validated natively, and posted nowhere: a permanently `disabled` submit and a
line of copy apologising for it, on the same page that advertises a safeguarding channel "read the
same day". A parent who types out what happened and finds the button dead is a safeguarding failure,
not a missing feature — which is why this is filed with the trust rail rather than with marketing.

**Why a table rather than sending mail from the action.** The email path here is an outbox drained by
cron (§14), keyed on `notifications.user_id` — a real account. A stranger has no account, so a
contact message cannot ride that rail directly. Committing the row and letting a trigger fan a
_notification_ out to staff puts it back on it: the staff notification is what becomes the email, the
request path never waits on Resend, and a message survives a Resend outage. That is the argument of
§14 applied to the one direction it had been left off.

**There is deliberately no client write path.** No INSERT policy and no INSERT grant, for `anon` or
for `authenticated`. An `anon` insert policy would let anyone POST straight to PostgREST and skip the
rate limit and the Turnstile check — the two things standing between a contact form and a spam relay.
Writes come only from `submitContactForm`, through `createAction()`, using the service-role client
because the actor is by definition not a user. The honeypot field is discarded server-side and never
reaches this table.

**The safeguarding partition is the same one `reports` has**, and for the same reason: the SELECT and
UPDATE policies read `(is_staff() and topic <> 'safeguarding') or is_admin()`, so a `moderator`
cannot see a safeguarding message at all. The notification trigger honours the same split — notifying
a moderator about a row they cannot open would leak the partition through the notification instead of
through the table.

**Retention.** There is no FK to `profiles`, on purpose, and `erase_account()` is untouched. This is
correspondence _with_ Noor from someone who may have no account, in the same category as `reports`,
which §0024 already documents as retained because safeguarding material is never erased on request.
Keying it to an account would create the expectation that closing an account deletes a safeguarding
disclosure — the opposite of the carve-out stated on `/safeguarding`.

---

## 17. Reading the audit trail (migration 0037)

```sql
read_audit_log(p_action, p_actor_id, p_subject_type, p_subject_id, p_since, p_before_id, p_limit)
  returns table (id, created_at, action, actor_id, actor_name,
                 subject_type, subject_id, before, after)   -- no ip, no user_agent

audit_payload_visible(jsonb)   -- recursive redaction, applied inside the reader
audit_redacted_keys()          -- the key list, as a function so tests can assert on it
```

F4 ("Immutable decision audit trail") is **P0**. The write half has been right since 0005: `audit_log`
has no policy and no grant, so no client role can read it, alter it or delete from it, and
`rls_coverage.test.sql` #2 and #9 hold that shut. The read half did not exist — **nobody could read
the trail at all**, which made the immutability guarantee unobservable and left the two runbook steps
that say "check `audit_log`" (§3 SEV1, §2 of the safeguarding runbook) describing a capability nothing
provided.

**A function, not a policy.** A SELECT policy plus a SELECT grant would have been four lines and would
have traded immutability for readability: a table a client role can reach is a table whose grants get
widened by the next migration that adds `update` to a convenient list. `audit_log` keeps zero policies
and zero grants; the one read path is a `security definer` function granted to `authenticated` and
gated on `is_staff()` inside. The gate raises `42501` rather than returning nothing, because an empty
result is indistinguishable from "nothing has happened yet" and that is how a broken grant hides.

**The result type cannot express `ip` or `user_agent`.** Both are columns on the table; neither is in
the return type. Staff read the whole of `profiles` under `profiles_select_self`, so a name or a phone
number is not a new disclosure to them — a raw IP address is. It appears nowhere in `profiles`, §5 is
explicit that raw addresses are never stored (hence `contact_messages.ip_hash`), and `contact.submit`
is a `public` action, so the table holds the addresses of anonymous visitors. F4 asks for "who, when,
what evidence", not for the network identity of everyone who ever acted. An incident responder needs
the address and has psql and the service role; that path is untouched.

**The safeguarding partition is carried through the trail.** `resolve_report()` writes
`('report.' || status, 'report', <report id>, {resolution})` for every report including the child-safety
ones. An unfiltered reader would hand a `moderator` the id, timestamp, handler and resolution text of
every safeguarding report — a back door with the front door correctly locked. The reader therefore
hides those rows from anyone who is not `is_admin()`, resolved by joining `reports` rather than by
matching on the action name, because a partition that depended on a string prefix would break the
first time somebody wrote a new action name.

**Payloads are redacted in the database, not in the template.** `before`/`after` are unconstrained
`jsonb`; today every writer records only structured scalars, but the type permits anything and the
obvious next audit writer is `jsonb_build_object('before', to_jsonb(old_row))`. This matters more here
than anywhere else in the schema because **`audit_log` is deliberately retained through erasure**
(§0024, which keeps it and is careful that its own row carries no personal data, "because recording
what was erased would defeat the erasure"). A `phone` in a payload would be a permanent copy of the
data a user asked us to destroy, sitting in the one table `erase_account()` does not touch — a DPDP
problem, not a display problem. `audit_payload_visible()` replaces the value of every key in
`audit_redacted_keys()` with `"[redacted]"` at any nesting depth, case-insensitively. The list is
exactly the four columns `AGENTS.md` names under the "cannot express" rule (phone, email, date of
birth, address) plus credentials and network identifiers; `gender` and `marital_status` are
deliberately **not** on it, because `scholar_public_profile()` publishes both to `anon` on purpose
(0030). Values are masked rather than dropped: a silent drop reads as "the payload never had one".

**Pagination is keyset, on `id`.** No `count(*) over ()`: the trail is the one table that only ever
grows, and a total forces the whole matching set to materialise for every page view (§the note in
migration 0021). `id` is a `bigserial`, so `id < p_before_id` is both a stable cursor and an index
range. `p_limit` is clamped to 200 inside the function.

`language plpgsql`, not `language sql`, for the reason migration 0022 documents: a `security definer`
SQL function is never inlined, so it is planned once with its arguments as placeholders, and seven
`(p_x is null or col = p_x)` predicates make the planner estimate ~1 row and choose nested loops over
the whole table. Two indexes were added alongside — `(action, id desc)` and `(actor_id, id desc)`;
`audit_log_subject_ix` from 0005 already serves the subject filters.

Covered by `supabase/tests/audit_log.test.sql` (30 assertions): the table is still shut, the reader
holds no write statement, the result type cannot name `ip`, a non-staff caller is refused, a moderator
cannot see a safeguarding report's row while an admin can, and the redaction is asserted both on the
helper and end-to-end through the reader — the latter because every assertion on the helper alone
would stay green if somebody deleted the call to it.

### 17.1 The partition holds for every row, and "Teacher" means the whole trail (migration 0043)

```sql
audit_admin_only_actions()   -- closed list of actions whose legacy rows carry no subject
read_audit_log(...)          -- same signature and grants; new partition predicate and 'scholar' meaning
```

**Subject-less rows leaked the partition.** `createAction({ audit: true })` wrote a second row for
every audited action — actor, action name, **no subject**. No join can partition a row that names
nothing, so a moderator could read `moderation.report` (actor = the reporter, including the reporter of
a child-safety report) and `moderation.resolve` (actor = the admin who closed it) for safeguarding
reports the rest of the system hides from them. Fixed in both layers:

- **Writers.** `createAction`'s `audit` option takes an `AuditSpec` that names the subject:
  `moderation.report` → `report`, `contact.resolve` → `contact_message`, `moderation.hideReview` →
  `review` (since 0046 written by `moderate_review()` instead, as `review.hide` / `review.restore` —
  §17.2), `verification.submit`/`withdraw` → `verification_request`. Actions whose `security definer`
  function already writes the row — `resolve_report`, `suspend_user`, `decide_verification` — set
  `audit: false` instead of adding a subject-less duplicate.
- **Reader.** A moderator sees a `report` or `contact_message` row only if the subject resolves to a
  **non**-safeguarding row (0037 asked "is there a safeguarding row?", which fails open for a subject
  that no longer resolves). Subject-less rows of `audit_admin_only_actions()` — the legacy rows already
  in the table, which can never be joined — are admin-only by name. That list is closed: every current
  writer of those actions names its subject, so it describes history rather than a rule new code must
  remember. `is_admin()` is evaluated once per call, not per row.

**`p_subject_type = 'scholar'` is a teacher's whole trail.** Approvals and rejections are filed under
`verification_request` (scholar id in `after`), submissions under the request id alone, suspensions
under `profile`, document expiry under `scholar`, and listing changes are subject-less
`onboarding.setListed` rows whose actor is the teacher. The History link on `/admin/scholars` asked for
`scholar` and so found one kind of event in four. With `p_subject_id` the reader matches all four for
that teacher; without it, for every teacher. The signature is unchanged, so 0037's grants carry over.

Covered by `supabase/tests/audit_partition.test.sql` (24 assertions): every shape of row a safeguarding
report or message can leave — the definer's own row, the new named rows, legacy subject-less rows, a
row whose subject no longer resolves — yields **zero** rows to a moderator through every filter the
reader offers, the ordinary rows still reach them, an admin sees all of it, and a teacher's History
contains the approval, submission, suspension, expiry and listing change and nothing about anyone else.
The file fails 13 of 24 against the 0037 reader.

### 17.2 What changed, findable by any part of its name (migration 0046)

```sql
read_audit_log(...)      -- same signature and grants; segment matching; after.report_id partition
moderate_review(p_review_id, p_hidden, p_reason, p_report_id) returns table (scholar_id, slug)
```

**The action filter matches the start of any dot-separated segment, case-insensitively.**
`p_action => 'report'` matched `report.actioned` but not `moderation.report`, so "who raised reports
this week" returned nothing — and the empty-state link on `/admin/reports` is `?action=report`. The old
reader also lower-cased the needle and not the action, so a camelCase action (`moderation.hideReview`)
could never be found by its own name. The match is `starts_with(lower(action), needle) or
position('.' || needle in lower(action)) > 0` — a literal match, so `%` and `_` mean themselves. The
partition predicates are unchanged and still ANDed in, so a wider match cannot surface a row a
moderator could not already see.

**Hiding and restoring a review are different rows.** `moderation.hideReview` was one createAction
row for both directions with no payload. `moderate_review()` does the update and writes
`review.hide` / `review.restore` with `before {is_hidden}` → `after {is_hidden, reason, report_id?}` in
one transaction, the shape `suspend_user()` already had, and writes nothing for a no-op. Both the
`/admin/reviews` path and the report-queue path call it, so the action layer's own row is gone
(`audit: false`). Staff-only, checked inside; a safeguarding report is admin-only.

**A decision taken on a report is partitioned with it.** Both new writers record the report they act on
as `after.report_id`. A moderator sees such a row only if that id resolves to a **non**-safeguarding
report — the same positive, fail-closed test §17.1 applies to `report` subjects — so an admin taking a
request down over a child-safety report does not tell every moderator so through the trail. What a
moderator can still see is the effect: a request marked taken down, or a review hidden. That is the same
disclosure `reviews.is_hidden` has always made, and a later `request.restore` row (which names no
report) is visible to them; neither says why.

Covered by `supabase/tests/request_moderation.test.sql` §7–§9.

---

## 18. Administering cities (migration 0038)

```sql
-- policies
cities_staff_read     for select to authenticated using (is_staff())
cities_admin_insert   for insert to authenticated with check (is_admin())
cities_admin_update   for update to authenticated using/with check (is_admin())
states_staff_read, countries_staff_read   -- so the admin list's joins cannot drop a row
-- no DELETE policy, deliberately

-- grants
grant insert, update on public.cities to authenticated;
grant usage on sequence public.cities_id_seq to authenticated;   -- serial PK
-- no DELETE grant, deliberately

-- integrity
create unique index cities_slug_uix on public.cities (slug);
check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 2 and 64)
check (not is_reserved_path_slug(slug))
check (length(btrim(name)) between 2 and 80)
trigger cities_derive_country_trg  before insert or update of state_id, country_id

-- functions
admin_list_cities(p_search, p_active, p_limit)   -- security INVOKER
  returns table (id, name, slug, state_id, state_name, state_slug, country_slug,
                 population, scholar_count, is_active, lat, lng)
admin_upsert_city(p_id, p_state_id, p_name, p_slug, p_population, p_lat, p_lng, p_is_active)
  returns int                                    -- security INVOKER
is_reserved_path_slug(text) returns boolean       -- immutable, usable in a CHECK
```

`/admin/cities` ("toggle active cities, seed data", docs/10 §3) was the last console surface not built.
Until this migration `cities` was **service-role-only**: every row came from `supabase/seed.sql` and a
city missed at seed time could be added only by writing a migration. Since M10 the city tree is also a
live public surface — `/[country]/[state]/[city]` and `/[country]/[state]/[city]/[category]` are
prerendered, listed in `src/app/sitemap.ts` and interlinked — so **adding a city creates public pages
and deactivating one removes them**.

**Read is staff, write is admin.** The same split `testimonials` makes, for the same reason: a
moderator handling a report about a city page needs to see the row, including a deactivated one, and
editing the platform's geography is editorial rather than triage. `ref_read_cities`
(`using (is_active)` for `anon, authenticated`) is untouched; policies are permissive and OR together,
so staff gain the inactive rows and nobody loses a read.

**Four invariants moved from code review into the database**, because a form cannot be code-reviewed:

1. **`slug` is globally unique.** `getCityBySlug()` resolves a bare slug with `.maybeSingle()`, the
   search parameter is `?city=<slug>` and the cache tag is `city:<slug>`. The table's only uniqueness
   was `(state_id, slug)`, so two Aurangabads — Maharashtra and Bihar, both real — were legal, and the
   second would have made `maybeSingle()` fail with PGRST116 for **both**: every request to either city
   page rendering "we do not have that city", with nothing in the log. The index is also the one
   `getCityBySlug()` never had; the composite constraint stays, being the row's natural key.
2. **`slug` is a URL path segment.** `New Delhi` yields `/india/delhi/New%20Delhi` in the sitemap, a
   canonical that does not match the page, and a cache tag with a space in it. The format CHECK is the
   substantive guard — it is what rejects spaces, dots, slashes, `..` and the empty string. The
   reserved-word CHECK beside it is defence in depth: a city slug sits at depth three, so nothing can
   shadow it today, but it makes the property `supabase/tests/taxonomy.test.sql` asserts true by
   construction, and the helper is there for `countries` and `states` whose slugs sit at depths one and
   two where a collision is immediate.
3. **`country_id` agrees with `state_id`.** Two NOT NULL columns with no constraint between them, so a
   city in Uttar Pradesh could be recorded as being in Pakistan — wrong `/[country]/` prefix, a page
   that renders "not found" for its own canonical URL, and a corrupted sitemap. A CHECK cannot express
   it (no subqueries), so it is a trigger that **overwrites** rather than validates: there is one right
   answer, and refusing would only teach the caller to send the value it is about to be told.
4. **A city is deactivated, never deleted.** `scholars.city_id`, `requests.city_id`,
   `bookings.seeker_city_id`, `profiles.city_id` and `institutions.city_id` are all
   `on delete set null`, so a delete silently un-locates every scholar in the city, takes the
   trigger-maintained `scholar_count` with it and 404s a public page with no record of why. There is no
   DELETE policy **and** no DELETE grant — either alone would stop it, and having both means no single
   stray line can open it.

**Both functions are `security invoker`**, which is the exception in this schema and is the point.
`admin_list_cities()` exists only because `location` is a PostGIS geography that PostgREST returns as
an opaque string (the reason `prayer_cities()` exists, 0019) and an edit form has to prefill latitude
and longitude; everything else in its result is a column PostgREST could return. Leaving it as invoker
keeps RLS the boundary and makes that testable from outside: a seeker holds EXECUTE and still sees
exactly the active cities `ref_read_cities` gives them, so `cities_staff_read` is provably what adds
the inactive ones. `admin_upsert_city()` likewise gets a row-level-security violation on insert and
zero rows on update when a moderator calls it — the database refusing, not the function deciding, and
zero rows is reported as a refusal rather than as success.

**One write path, full replace rather than patch.** Two moderation paths in this codebase drifted apart
because there were two writers (see the note on `hide-review.ts`); the second writer is the one that
forgets the coordinate handling, the trim or the cache tag. The form always sends every field, so
`admin_upsert_city` replaces the row — which is what makes clearing a value possible at all. That
matters for coordinates specifically: a city recorded at the wrong position must be removable from the
prayer picker without deleting the city, and "null means leave alone" cannot express it. Latitude and
longitude are required together and range-checked, because half a position puts the prayer widget in
the Gulf of Guinea and presents the result as local prayer times.

Covered by `supabase/tests/cities_admin.test.sql` (29 assertions), which runs as `authenticated` with a
real JWT claim rather than as `postgres` — a superuser bypasses both RLS and grants, so a test written
that way would pass against a table with no policies at all. Canaries proven: widening
`cities_admin_insert` to `is_staff()` fails test 19 by name; dropping `cities_slug_not_reserved` fails
test 10.

---

## 19. Naming the other party in a conversation (migration 0040)

```sql
conversation_counterparties()
  returns table (conversation_id uuid, display_name text)   -- no user id, no contact column
  security definer, search_path = ''
  -- execute: authenticated only; revoked from public and anon
```

**The defect.** The inbox and every thread header named the other party "Someone", on both rails and
for both sides, while the enquiry page one click away named them correctly. The names were available
from `booking_counterparty_names()` (0029) and `application_counterparty_names()` (0032); what was
missing was the key. `getInbox()` found the other party by embedding
`conversation_participants(user_id)`, and `conversation_participants_self_read` (§9) returns only
the caller's own row — so there was never an "other" to look up. The same gap showed on
`/dashboard/applications` for a scholar, whose only route to the seeker is `requests.seeker_id` on a
table that is owner-read-only (§15.3).

**Why a function and not a policy.** Letting participants read each other's participant rows needs a
self-referencing policy and would publish `last_read_at` — read receipts — which is a product
decision nobody has made. `profiles` gains no third read path under any circumstances (§9, PRD TS-1).
So this is the pattern of 0029 and 0034: scoped to `auth.uid()`, with no argument to tamper with, and
a return type that cannot express a phone number, an email, a date of birth, an address or even the
other party's user id — so it hands a scholar nothing about a seeker that 0034 deliberately withheld.

It reveals no more than already ships: two users share a conversation exactly when they are the two
parties to a booking (`create_booking_conversation()`, 0017) or an application
(`on_application_created()`, 0032), and 0029/0032 already give each the other's display name in
those cases.

Covered by `supabase/tests/conversation_counterparties.test.sql` (12 assertions): the return shape,
`security definer` with a pinned `search_path`, the grants, both rails from the seeker's side, the
scholar's side of the request rail, that the caller is never their own counterparty, that a
conversation partner still reads zero `profiles` rows and zero foreign participant rows, and that a
caller in no conversations — even one holding the admin claim — gets nothing.

---

## 20. Your own message is never unread; a reply names who replied (migration 0042)

**Read markers.** Unread is `conversations.last_message_at > conversation_participants.last_read_at`,
read identically by the inbox's "New" pill and the sidebar badge. Nothing advanced the _sender's_
marker, so every message you sent flagged the thread as unread for you. `touch_conversation()` — the
after-insert trigger on `messages` that already writes `last_message_at` — now also sets the sender's
`last_read_at` to `greatest(last_read_at, new.created_at)` in the same transaction. It holds for any
insert, including a direct PostgREST call, and never moves a marker backwards. Existing rows were
backfilled for participants whose conversation's newest message is their own.

**Names on the request rail.** `on_application_created()` (§15) told the seeker "Someone has offered
to help with RQ-…". It now reads the applicant's `display_name` / `full_name` — and no other column of
`profiles` — into a text variable, falling back to "A scholar" for an erased account. The seeker
already receives that name from `application_counterparty_names()`; no phone, email, date of birth or
address can reach the notification or the email it queues (PRD TS-1). The booking rail's equivalent
("… is asking about Tarawih") is written by the action from the seeker's own, self-readable row.

Covered by `supabase/tests/sender_read_marker.test.sql` (8 assertions).

## 21. Erasure tombstones and the slug-privacy guard (migration 0044)

0041's `scholars_slug_privacy` trigger refuses a slug with a run of seven or more digits.
`erase_account()` (0024) tombstoned an erased scholar's slug as `deleted-<12 hex chars of the id>`,
which is all digits often enough (every seeded `11111111-…` id) that erasing such a scholar raised
23514 and rolled the erasure back. 0044 maps the tombstone's digits to letters
(`translate(…, '0123456789', 'ghijkmnpqr')`, the mapping `opaque_scholar_slug()` uses), and
`enforce_slug_privacy()` exempts exactly `^deleted-[a-r]{12}$`: those letters come from the id,
never from an email or phone, so the guard's email check could only ever misfire there.
`account_erasure.test.sql` exercises it on a seeded all-digit id.

## 22. Unanswered-enquiry reminders (migration 0045)

```sql
create table public.booking_nudges (
  booking_id uuid references public.bookings(id) on delete cascade,
  kind text check (kind in ('scholar_reply_48h', 'seeker_alternatives_72h')),
  sent_at timestamptz not null default now(),
  primary key (booking_id, kind)
);

nudge_pending_scholars(p_after interval default '48 hours') returns int     -- claim + notify, one statement
seeker_nudges_due(p_after interval default '72 hours', p_limit int)          -- read-only selection
record_seeker_nudge(p_booking_id, p_title, p_body, p_url, p_data, p_after)  -- claim + notify, returns boolean
```

All three are `security definer` and `service_role`-only, driven by `/api/cron/maintenance` after
`expire_stale_bookings()` (docs/03 UF-1, docs/10 §1).

**A table, not columns on `bookings`.** `bookings` is table-level `UPDATE` for `authenticated`,
policed by `bookings_party_update`: a party may write any column of their own booking. A
`seeker_nudged_at` column would be writable by the scholar, who could stamp it and stop the platform
pointing the seeker at their competitors. `booking_nudges` has RLS on, **no policy and no client
grant** — it is in the documented service-role-only set in `rls_coverage.test.sql`, like
`email_outbox`.

**At most once.** Every marker is written `insert … on conflict (booking_id, kind) do nothing
returning`, and the notification is written only for markers this call returned, in the same
transaction. Two overlapping cron runs serialise on the key: the second inserts nothing and notifies
nobody. Selection is `status = 'pending' and created_at <= now() - p_after and expires_at > now()`,
so an answered, expired or too-young enquiry is never reminded; `record_seeker_nudge` repeats the
test inside its claiming insert, so a booking answered between selection and send claims nothing.
The recipient is read from the booking, never supplied by the caller.

**Who chooses the 72h suggestions.** The application, through `search_scholars()` (the same path and
ranking as search, so TS-1 and TS-4 hold by construction), regrouped by `rankAlternatives()` — see
docs/10 §2. The database owns _which bookings are due_ and _that each is told once_.

**Email** follows from the `notifications` insert via the outbox trigger (§14), so opt-out,
suspension and erasure apply unchanged. `supabase/tests/booking_nudges.test.sql` covers selection,
idempotency across repeated runs, routing, the email preference and client reach.

## 23. Google Meet lessons (migration 0049, ADR-015)

```sql
create table public.google_connections (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  refresh_token_enc text not null,   -- 'v1.<iv>.<ciphertext>.<tag>', AES-256-GCM, bound to user_id
  status text not null default 'active' check (status in ('active', 'invalid')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.booking_meetings (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  provider text not null default 'google-meet',
  url text not null check (url ~ '^https://meet\.google\.com/[a-z0-9-]+$'),
  created_at timestamptz not null default now()
);

my_google_connection() returns boolean   -- security definer; "am I connected?" for the caller only
```

**`google_connections`** holds a teacher's Google refresh token, encrypted by the application
(`src/lib/google/crypto.ts`, key `GOOGLE_TOKEN_ENCRYPTION_KEY`) before it is written. RLS is on with
**no policy and no grant to `anon`/`authenticated`**: only `service_role` reads or writes it, so the
token cannot be fetched through PostgREST by anyone. It is in the service-role-only set in
`rls_coverage.test.sql`. Owners learn whether they are connected through `my_google_connection()`,
whose boolean return type cannot express the token. Account erasure deletes the row via a trigger on
`profiles.deleted_at` (the profile row itself is kept, so `on delete cascade` would never fire).

**`booking_meetings`, not a column on `bookings`.** `bookings` is table-level `UPDATE` for
`authenticated` (see §22): a `meeting_url` column would let the teacher point both people at any URL.
Here the two parties (and staff) get `SELECT` only; the server action writes through the service role,
and a `CHECK` accepts nothing but a `https://meet.google.com/...` URL.
`supabase/tests/google_meet.test.sql` proves a user cannot select the token table, sees only their own
connection state, cannot write a link, and that a stranger cannot read one.
