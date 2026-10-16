-- ═════════════════════════════════════════════════════════════════════════════
-- 0002 · Identity, authorisation, reference data
-- Source of truth: docs/04-data-model.md §2–3
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── Identity ────────────────────────────────────────────────────────────────
-- `profiles` is the single identity record. `scholars` (0003) extends it 1:1.
-- Two half-populated user tables is the classic failure here; there is one.
create table public.profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  full_name      text not null check (length(btrim(full_name)) between 2 and 120),
  display_name   text,
  avatar_url     text,
  gender         public.gender_t,
  -- 13 years is the floor for holding an account at all; scholars are adults,
  -- enforced separately at onboarding.
  date_of_birth  date check (date_of_birth < current_date - interval '13 years'),
  phone          text,                                   -- E.164. NEVER exposed publicly (TS-1)
  phone_verified boolean not null default false,
  locale         text not null default 'en',
  timezone       text not null default 'Asia/Kolkata',
  onboarded_at   timestamptz,
  suspended_at   timestamptz,
  suspended_reason text,
  deleted_at     timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

comment on column public.profiles.phone is
  'E.164. Never rendered in public HTML/JSON; released only when a booking reaches accepted (PRD TS-1).';

create table public.user_roles (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  role       public.app_role not null,
  granted_by uuid references public.profiles(id),
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

-- ─── Geography ───────────────────────────────────────────────────────────────
create table public.countries (
  id         serial primary key,
  iso2       char(2) unique not null,
  name       text not null,
  slug       text unique not null,
  phone_code text,
  currency   char(3) not null default 'INR',
  is_active  boolean not null default true
);

create table public.states (
  id         serial primary key,
  country_id int not null references public.countries(id) on delete cascade,
  name       text not null,
  slug       text not null,
  is_active  boolean not null default true,
  unique (country_id, slug)
);

create table public.cities (
  id         serial primary key,
  state_id   int not null references public.states(id) on delete cascade,
  country_id int not null references public.countries(id) on delete cascade,
  name       text not null,
  slug       text not null,
  location   extensions.geography(Point, 4326),
  population int,
  -- Trigger-maintained (0007). Powers "Popular cities" without a count(*) join.
  scholar_count int not null default 0,
  is_active  boolean not null default true,
  unique (state_id, slug)
);

create index cities_location_gix on public.cities using gist (location);
create index cities_name_trgm_ix on public.cities using gin (name extensions.gin_trgm_ops);
create index cities_country_ix   on public.cities (country_id) where is_active;

-- ─── Catalogue ───────────────────────────────────────────────────────────────
create table public.languages (
  id          serial primary key,
  code        text unique not null,
  name        text not null,
  native_name text,
  direction   text not null default 'ltr' check (direction in ('ltr', 'rtl'))
);

create table public.services (
  id           serial primary key,
  slug         text unique not null,
  name         text not null,
  description  text,
  icon         text,
  category     text not null,
  -- Drives the TS-2 gate: a scholar must reach document_verified before a
  -- service flagged here can be listed at all.
  involves_minors boolean not null default false,
  default_mode public.teaching_mode not null default 'both',
  sort_order   int not null default 0,
  is_active    boolean not null default true
);

comment on column public.services.involves_minors is
  'Gates listing on verification_level >= document_verified (PRD TS-2).';

create table public.institutions (
  id          serial primary key,
  name        text not null,
  slug        text unique not null,
  city_id     int references public.cities(id) on delete set null,
  kind        text,      -- madrasa | jamia | darul_uloom | university
  -- An allow-list built over time; a match here speeds up adjudication but is
  -- never a substitute for looking at the document.
  is_verified boolean not null default false,
  website     text
);

-- ─── auth.users → profiles ───────────────────────────────────────────────────
-- A profile must exist before anything can FK to it, so this runs on insert
-- rather than being the application's job.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      split_part(new.email, '@', 1)
    ),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'seeker')
  on conflict do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─── Role claim in the JWT ───────────────────────────────────────────────────
-- RLS reads a claim rather than querying user_roles. A policy that SELECTs to
-- check a role causes recursive policy evaluation and a per-row query; this
-- avoids both (docs/04 §0.4).
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  claims    jsonb;
  top_role  public.app_role;
begin
  select ur.role
    into top_role
    from public.user_roles ur
   where ur.user_id = (event ->> 'user_id')::uuid
   order by case ur.role
              when 'admin'     then 4
              when 'moderator' then 3
              when 'scholar'   then 2
              else 1
            end desc
   limit 1;

  claims := coalesce(event -> 'claims', '{}'::jsonb);
  claims := jsonb_set(claims, '{user_role}', to_jsonb(coalesce(top_role::text, 'seeker')));
  return jsonb_set(event, '{claims}', claims);
end;
$$;

grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from authenticated, anon, public;
grant select on table public.user_roles to supabase_auth_admin;

-- ─── Policy helpers ──────────────────────────────────────────────────────────
create or replace function public.jwt_role()
returns public.app_role
language sql
stable
set search_path = ''
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'user_role', ''),
    'seeker'
  )::public.app_role;
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.jwt_role() in ('moderator', 'admin');
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.jwt_role() = 'admin';
$$;

-- ─── updated_at ──────────────────────────────────────────────────────────────
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch
  before update on public.profiles
  for each row execute function public.touch_updated_at();
