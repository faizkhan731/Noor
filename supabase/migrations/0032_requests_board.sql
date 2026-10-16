-- ═════════════════════════════════════════════════════════════════════════════
-- 0032 · The requests board
-- Source of truth: docs/04-data-model.md §12, docs/adr/004-requests-board.md
--
-- Until now demand only ever travelled seeker → scholar: a seeker found someone
-- and sent an enquiry (`bookings`). This adds the other direction — a seeker
-- posts what they need, scholars discover it and pitch.
--
-- WHY THIS IS NOT A NULLABLE `bookings.scholar_id`
--
-- `bookings.scholar_id` is NOT NULL and carries a nine-state machine, the
-- contact-unlock timestamp, review eligibility and the response-rate aggregate.
-- Making it nullable to hold an unaddressed request would mean every one of
-- those invariants had to start asking "…but is there a scholar yet?", and the
-- first one that forgot would be a hole in the trust rail. A request is a
-- different noun with a different lifecycle; it gets its own table, and turns
-- INTO a booking through the existing door when a seeker decides to hire.
--
-- WHAT A SCHOLAR MAY SEE
--
-- Nothing on this table is publicly readable. RLS restricts `requests` to its
-- owner and to staff; scholars reach the board only through `browse_requests()`
-- and `request_detail()`, whose RETURN TYPES CANNOT EXPRESS a phone number, an
-- email address or a street address (the pattern from 0029). A policy widened by
-- mistake is a leak; a column that is never returned cannot become one.
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── Enums ───────────────────────────────────────────────────────────────────
-- `withdrawn` and `expired` are deliberately distinct from `fulfilled`: they say
-- different things about whether the platform worked, and averaging them would
-- make the fill-rate metric a lie.
create type public.request_status as enum (
  'open', 'paused', 'fulfilled', 'expired', 'withdrawn'
);

-- Who the teaching is for. Drives safeguarding: 'children' requires that any
-- scholar who applies has reached document_verified (PRD TS-2), enforced below
-- rather than in the action layer.
create type public.request_audience as enum (
  'myself', 'children', 'family', 'institute', 'masjid'
);

-- Coarse time-of-day buckets. Deliberately NOT a replacement for
-- `availability_rules`, which is precise and weekday-aware — this is the
-- vocabulary ordinary people actually use when they say when they are free, and
-- it is what both sides of the board filter on.
create type public.time_of_day as enum ('morning', 'afternoon', 'evening', 'night');

create type public.application_status as enum (
  'sent', 'shortlisted', 'declined', 'withdrawn'
);

-- ─── Requests ────────────────────────────────────────────────────────────────
create table public.requests (
  id        uuid primary key default gen_random_uuid(),
  reference text unique not null
    default ('RQ-' || upper(substr(md5(gen_random_uuid()::text), 1, 8))),

  seeker_id uuid not null references public.profiles(id) on delete cascade,

  title text not null check (length(btrim(title)) between 4 and 120),

  audience public.request_audience not null default 'myself',
  mode     public.teaching_mode    not null default 'online',

  -- Empty means "any time" rather than "no time": a seeker who does not care
  -- must not be filtered out of every scholar's board.
  times public.time_of_day[] not null default '{}',

  -- Titles the seeker specifically asked for ("a Hafiz", "a Mufti"). Optional:
  -- most people describe the service they want, not the credential.
  desired_titles public.scholar_title[] not null default '{}',

  learner_count  smallint check (learner_count between 1 and 500),
  -- Who will be taught, so a scholar who only teaches women is not shown a
  -- request for a boys' class. Stated by the seeker, never inferred (PRD TS-3).
  learner_gender public.teaches_gender_t,

  city_id    int references public.cities(id)    on delete set null,
  state_id   int references public.states(id)    on delete set null,
  country_id int references public.countries(id) on delete set null,

  budget_min_minor bigint check (budget_min_minor >= 0),
  budget_max_minor bigint,
  budget_currency  char(3) not null default 'INR',
  budget_period    public.rate_period not null default 'month',
  constraint request_budget_ordered check (
    budget_min_minor is null or budget_max_minor is null
    or budget_max_minor >= budget_min_minor
  ),

  -- Free text, and therefore the one place a seeker can accidentally publish
  -- their own phone number to every scholar on the platform. Redacted by a
  -- trigger below, not by the form.
  notes          text check (length(notes) <= 2000),
  notes_redacted boolean not null default false,

  status public.request_status not null default 'open',

  -- Trigger-maintained (below). The board sorts and the seeker's list counts on
  -- this; neither should have to aggregate applications.
  application_count int not null default 0,

  -- An open request with no end date becomes a graveyard listing. 45 days is
  -- long enough for a Ramadan-season search and short enough that the board
  -- stays honest; the maintenance cron expires them (see 0007's sibling sweep).
  expires_at   timestamptz not null default now() + interval '45 days',
  fulfilled_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  -- Offline teaching without a location cannot be matched to anyone.
  constraint request_offline_needs_city check (
    mode = 'online' or city_id is not null
  )
);

create trigger requests_touch
  before update on public.requests
  for each row execute function public.touch_updated_at();

-- Partial: only open requests are ever browsed, so the index stays small as
-- fulfilled and expired rows accumulate.
create index requests_board_ix on public.requests (created_at desc)
  where status = 'open';
create index requests_city_ix  on public.requests (city_id)  where status = 'open';
create index requests_state_ix on public.requests (state_id) where status = 'open';
create index requests_seeker_ix on public.requests (seeker_id, created_at desc);
create index requests_expiry_ix on public.requests (expires_at) where status = 'open';

-- ─── Which services a request is asking for ──────────────────────────────────
-- A child table rather than a `text[]` of slugs: a slug array cannot be foreign
-- keyed, so a service renamed or retired next year would leave requests
-- pointing at nothing, and the board would silently stop matching them.
create table public.request_services (
  request_id uuid not null references public.requests(id) on delete cascade,
  service_id int  not null references public.services(id) on delete cascade,
  primary key (request_id, service_id)
);
create index request_services_service_ix on public.request_services (service_id);

-- ─── Applications ────────────────────────────────────────────────────────────
create table public.request_applications (
  id         uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id)  on delete cascade,
  scholar_id uuid not null references public.scholars(id)  on delete cascade,

  status public.application_status not null default 'sent',

  -- The opening message. A floor of 20 characters is not bureaucracy: a board
  -- where every application reads "interested" is a board no seeker will read.
  pitch text not null check (length(btrim(pitch)) between 20 and 1500),
  pitch_redacted boolean not null default false,

  quoted_amount_minor bigint check (quoted_amount_minor >= 0),
  quoted_currency     char(3) not null default 'INR',
  quoted_period       public.rate_period,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- One pitch per scholar per request. Enforced here rather than in the action
  -- layer so a double-tap on a flaky connection cannot spam a seeker.
  unique (request_id, scholar_id)
);

create trigger request_applications_touch
  before update on public.request_applications
  for each row execute function public.touch_updated_at();

create index request_applications_request_ix
  on public.request_applications (request_id, created_at desc);
create index request_applications_scholar_ix
  on public.request_applications (scholar_id, created_at desc);

-- ─── Applications carry a conversation ───────────────────────────────────────
-- `conversations` was 1:1 with a booking. It is now 1:1 with a booking OR an
-- application — exactly one, asserted by the check rather than left to whoever
-- inserts next.
alter table public.conversations
  add column application_id uuid unique
    references public.request_applications(id) on delete cascade;

alter table public.conversations
  add constraint conversation_has_one_subject
    check (num_nonnulls(booking_id, application_id) = 1);

-- ─── Guards ──────────────────────────────────────────────────────────────────

-- Redact contact details out of the two free-text fields on this rail, reusing
-- the function the message trigger already uses (0017).
--
-- On a request this is unconditional and stays that way: a request is broadcast
-- to every scholar on the platform, so there is no counterparty to "unlock"
-- with. On an application it is unconditional for the same reason in reverse —
-- the pitch is the scholar's first contact with a stranger, and PRD TS-1 puts
-- the release of contact details behind an accepted booking, not behind a pitch.
create or replace function public.redact_request_text()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_clean text;
begin
  if tg_table_name = 'requests' then
    if new.notes is null then
      new.notes_redacted := false;
      return new;
    end if;
    v_clean := public.redact_contact_details(new.notes);
    new.notes_redacted := v_clean is distinct from new.notes;
    new.notes := v_clean;
  else
    v_clean := public.redact_contact_details(new.pitch);
    new.pitch_redacted := v_clean is distinct from new.pitch;
    new.pitch := v_clean;
  end if;

  return new;
end;
$$;

create trigger requests_redact_notes
  before insert or update of notes on public.requests
  for each row execute function public.redact_request_text();

create trigger request_applications_redact_pitch
  before insert or update of pitch on public.request_applications
  for each row execute function public.redact_request_text();

-- Safeguarding, in the database (PRD TS-2).
--
-- A request whose audience is `children` may only be applied to by a scholar who
-- has reached document_verified. The action layer checks this too, for the sake
-- of a decent error message — but this is the check that actually holds, because
-- it also covers a direct PostgREST insert.
create or replace function public.enforce_application_safeguarding()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_audience public.request_audience;
  v_status   public.request_status;
  v_level    public.verification_level;
begin
  select r.audience, r.status into v_audience, v_status
    from public.requests r where r.id = new.request_id;

  if v_status is distinct from 'open' then
    raise exception 'that request is no longer open' using errcode = '23514';
  end if;

  if v_audience = 'children' then
    select s.verification_level into v_level
      from public.scholars s where s.id = new.scholar_id;

    if v_level < 'document_verified' then
      raise exception
        'Sanad document verification is required before applying to teach children'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

create trigger request_applications_safeguarding
  before insert on public.request_applications
  for each row execute function public.enforce_application_safeguarding();

-- A seeker must not apply to their own request. Cheap, and it keeps the
-- application count meaningful.
create or replace function public.enforce_application_not_self()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.requests r
     where r.id = new.request_id and r.seeker_id = new.scholar_id
  ) then
    raise exception 'you cannot apply to your own request' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger request_applications_not_self
  before insert on public.request_applications
  for each row execute function public.enforce_application_not_self();

-- ─── Application side effects ────────────────────────────────────────────────
-- The conversation, the counter and the seeker's notification are all written
-- by one trigger so they cannot get out of step with each other. The action
-- layer inserts a row; everything that must be true afterwards happens here.
create or replace function public.on_application_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conversation uuid;
  v_seeker       uuid;
  v_reference    text;
begin
  select r.seeker_id, r.reference into v_seeker, v_reference
    from public.requests r where r.id = new.request_id;

  insert into public.conversations (application_id) values (new.id)
  returning id into v_conversation;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_conversation, v_seeker), (v_conversation, new.scholar_id);

  update public.requests
     set application_count = application_count + 1
   where id = new.request_id;

  insert into public.notifications (user_id, kind, title, body, url, data)
  values (
    v_seeker,
    'booking_request',
    'A scholar replied to your request',
    'Someone has offered to help with ' || coalesce(v_reference, 'your request') || '.',
    '/dashboard/my-requests/' || new.request_id::text,
    jsonb_build_object('requestId', new.request_id, 'applicationId', new.id)
  );

  return null;
end;
$$;

create trigger request_applications_created
  after insert on public.request_applications
  for each row execute function public.on_application_created();

create or replace function public.on_application_withdrawn()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'withdrawn' and old.status is distinct from 'withdrawn' then
    update public.requests
       set application_count = greatest(application_count - 1, 0)
     where id = new.request_id;
  end if;
  return null;
end;
$$;

create trigger request_applications_withdrawn
  after update of status on public.request_applications
  for each row execute function public.on_application_withdrawn();

-- ─── Message redaction across both conversation kinds ────────────────────────
-- 0017's version joined `bookings` unconditionally. An application conversation
-- has no booking, so the join found nothing, `v_unlocked` came back NULL and the
-- message was redacted — the right answer, but by accident. Rewritten so the
-- rule is stated rather than stumbled into.
create or replace function public.enforce_message_redaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_unlocked timestamptz;
  v_clean    text;
begin
  -- Only a booking can unlock contact details, and only by being accepted
  -- (PRD TS-1). An application conversation therefore stays redacted for its
  -- whole life; the way out is for the seeker to hire, which creates a booking.
  select b.contact_unlocked_at into v_unlocked
    from public.conversations c
    join public.bookings b on b.id = c.booking_id
   where c.id = new.conversation_id;

  if v_unlocked is not null then
    new.redacted := false;
    return new;
  end if;

  v_clean := public.redact_contact_details(new.body);
  new.redacted := v_clean is distinct from new.body;
  new.body := v_clean;

  return new;
end;
$$;

-- ─── Telling scholars a request matches them ─────────────────────────────────
-- Fan-out is capped at 40 recipients, ordered by verification then rating. An
-- uncapped notify would write one row per listed scholar on every post, which
-- at any real scale is both a write storm and a spam complaint.
--
-- The cap is deliberate and visible rather than silent: a request that matches
-- 400 scholars notifies the 40 most credible, and the other 360 still find it on
-- the board.
create or replace function public.notify_matching_scholars()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status <> 'open' then
    return null;
  end if;

  insert into public.notifications (user_id, kind, title, body, url, data)
  select s.id,
         'system',
         'A new request matches your profile',
         new.title,
         '/dashboard/opportunities/' || new.id::text,
         jsonb_build_object('requestId', new.id)
    from public.scholars s
   where s.status = 'listed'
     -- Mode has to be compatible in the direction that matters: an online
     -- request needs someone who teaches online.
     and (
       (new.mode = 'online'  and s.teaches_online)
       or (new.mode = 'offline' and s.teaches_offline
           and (s.city_id = new.city_id or s.can_relocate))
     )
     -- Who they teach, if the seeker said.
     and (
       new.learner_gender is null
       or s.teaches_gender = 'both'
       or s.teaches_gender = new.learner_gender
     )
     -- Safeguarding: an unverified scholar is not told about children's work
     -- they would not be allowed to apply for anyway.
     and (new.audience <> 'children' or s.verification_level >= 'document_verified')
     -- At least one service in common. The request's services are written after
     -- the request row itself, so this matches on the *first* statement only
     -- when they arrive together; the action layer inserts services first for
     -- exactly that reason and then flips the status to 'open'.
     and exists (
       select 1
         from public.request_services rs
         join public.scholar_services ss
           on ss.service_id = rs.service_id and ss.is_active
        where rs.request_id = new.id
          and ss.scholar_id = s.id
     )
   order by s.verification_level desc, s.rating_avg desc, s.completion_score desc
   limit 40;

  return null;
end;
$$;

-- Fires on the transition INTO open, not on insert: the composer writes the
-- request as 'paused', attaches its services, then opens it. Notifying on insert
-- would run before a single service row existed and match nobody.
create trigger requests_notify_matches
  after update of status on public.requests
  for each row
  when (new.status = 'open' and old.status is distinct from 'open')
  execute function public.notify_matching_scholars();

-- ─── RLS ─────────────────────────────────────────────────────────────────────
alter table public.requests             enable row level security;
alter table public.request_services     enable row level security;
alter table public.request_applications enable row level security;

-- Note what is absent: any policy granting `anon` or a general `authenticated`
-- read. Scholars reach the board through browse_requests() only.
create policy requests_owner_all on public.requests
  for all to authenticated
  using (seeker_id = (select auth.uid()) or public.is_staff())
  with check (seeker_id = (select auth.uid()));

create policy request_services_owner_all on public.request_services
  for all to authenticated
  using (exists (
    select 1 from public.requests r
     where r.id = request_services.request_id
       and (r.seeker_id = (select auth.uid()) or public.is_staff())
  ))
  with check (exists (
    select 1 from public.requests r
     where r.id = request_services.request_id
       and r.seeker_id = (select auth.uid())
  ));

-- Both parties read an application; the scholar writes it, the seeker moves its
-- status. Column-level protection (a seeker must not rewrite the pitch) is
-- handled by the trigger below, because RLS can restrict rows but not columns.
create policy request_applications_party_read on public.request_applications
  for select to authenticated
  using (
    scholar_id = (select auth.uid())
    or exists (
      select 1 from public.requests r
       where r.id = request_applications.request_id
         and r.seeker_id = (select auth.uid())
    )
    or public.is_staff()
  );

create policy request_applications_scholar_insert on public.request_applications
  for insert to authenticated
  with check (scholar_id = (select auth.uid()));

create policy request_applications_party_update on public.request_applications
  for update to authenticated
  using (
    scholar_id = (select auth.uid())
    or exists (
      select 1 from public.requests r
       where r.id = request_applications.request_id
         and r.seeker_id = (select auth.uid())
    )
  )
  with check (
    scholar_id = (select auth.uid())
    or exists (
      select 1 from public.requests r
       where r.id = request_applications.request_id
         and r.seeker_id = (select auth.uid())
    )
  );

-- What each side may change, which RLS cannot express.
create or replace function public.protect_application_content()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_staff() then
    return new;
  end if;

  if (select auth.uid()) = new.scholar_id then
    -- A scholar may withdraw. They may not shortlist themselves.
    if new.status is distinct from old.status and new.status <> 'withdrawn' then
      raise exception 'a scholar may only withdraw their own application'
        using errcode = '42501';
    end if;
  else
    -- The seeker: status only, never the pitch or the quote.
    if new.pitch is distinct from old.pitch
       or new.quoted_amount_minor is distinct from old.quoted_amount_minor
       or new.quoted_period is distinct from old.quoted_period
    then
      raise exception 'only the applicant may edit their application'
        using errcode = '42501';
    end if;
    if new.status = 'withdrawn' then
      raise exception 'only the applicant may withdraw an application'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

create trigger request_applications_protect
  before update on public.request_applications
  for each row execute function public.protect_application_content();

-- ─── Grants ──────────────────────────────────────────────────────────────────
-- Least privilege, per table, as in 0010. No delete on applications: withdrawing
-- is a status, and a seeker must not be able to make a pitch vanish.
grant select, insert, update, delete on table public.requests         to authenticated;
grant select, insert, delete        on table public.request_services  to authenticated;
grant select, insert, update        on table public.request_applications to authenticated;

-- ─── The anonymised board ────────────────────────────────────────────────────
-- The composite type IS the privacy boundary. There is no phone column, no email
-- column and no address column here, so no future change to a policy, a view or
-- a join can make one appear.
create type public.request_card as (
  id                uuid,
  reference         text,
  title             text,
  audience          public.request_audience,
  mode              public.teaching_mode,
  times             public.time_of_day[],
  desired_titles    public.scholar_title[],
  learner_count     smallint,
  learner_gender    public.teaches_gender_t,
  city_name         text,
  state_name        text,
  country_name      text,
  budget_min_minor  bigint,
  budget_max_minor  bigint,
  budget_currency   char(3),
  budget_period     public.rate_period,
  notes             text,
  service_slugs     text[],
  service_names     text[],
  application_count int,
  has_applied       boolean,
  created_at        timestamptz,
  expires_at        timestamptz,
  total_count       bigint
);

comment on type public.request_card is
  'The only shape in which a request leaves the database for anyone but its '
  'author. Deliberately cannot express phone, email or street address (PRD TS-1).';

-- plpgsql, not sql — the reason is written up in AGENTS.md and migration 0022.
-- A `security definer` SQL function is never inlined, so it is planned once with
-- every argument a placeholder; with this many `($n is null or …)` predicates the
-- planner multiplies their selectivities, estimates one row and picks nested
-- loops over the whole table. plpgsql's plan cache keeps using custom plans while
-- they cost less.
create or replace function public.browse_requests(
  p_q          text default null,
  p_city       text default null,
  p_state      text default null,
  p_services   text[] default null,
  p_mode       public.teaching_mode default null,
  p_times      public.time_of_day[] default null,
  p_audience   public.request_audience default null,
  p_limit      int default 12,
  p_offset     int default 0
)
returns setof public.request_card
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  return query
  -- Page before you expand (migration 0021): rank and LIMIT on the cheap
  -- columns first, then attach the per-row service arrays only for the rows
  -- actually returned. `count(*) over ()` in the outer select would force the
  -- whole matching set to materialise and run the aggregates for every match.
  with matched as (
    select r.id, r.created_at, count(*) over () as total_count
      from public.requests r
      left join public.cities  ci on ci.id = r.city_id
      left join public.states  st on st.id = r.state_id
     where r.status = 'open'
       and r.expires_at > now()
       and (p_q is null or r.title ilike '%' || p_q || '%')
       and (p_city  is null or ci.slug = p_city)
       and (p_state is null or st.slug = p_state)
       and (p_mode is null or r.mode = p_mode)
       and (p_audience is null or r.audience = p_audience)
       -- Empty `times` on the request means "any time", so it matches every
       -- filter rather than none.
       and (p_times is null or r.times = '{}' or r.times && p_times)
       and (
         p_services is null
         or exists (
           select 1 from public.request_services rs
             join public.services sv on sv.id = rs.service_id
            where rs.request_id = r.id and sv.slug = any (p_services)
         )
       )
     order by r.created_at desc
     limit greatest(p_limit, 0)
    offset greatest(p_offset, 0)
  )
  select r.id,
         r.reference,
         r.title,
         r.audience,
         r.mode,
         r.times,
         r.desired_titles,
         r.learner_count,
         r.learner_gender,
         ci.name,
         st.name,
         co.name,
         r.budget_min_minor,
         r.budget_max_minor,
         r.budget_currency,
         r.budget_period,
         r.notes,
         coalesce(sv.slugs, '{}'),
         coalesce(sv.names, '{}'),
         r.application_count,
         exists (
           select 1 from public.request_applications ra
            where ra.request_id = r.id
              and ra.scholar_id = v_me
              and ra.status <> 'withdrawn'
         ),
         r.created_at,
         r.expires_at,
         m.total_count
    from matched m
    join public.requests r  on r.id = m.id
    left join public.cities    ci on ci.id = r.city_id
    left join public.states    st on st.id = r.state_id
    left join public.countries co on co.id = r.country_id
    left join lateral (
      select array_agg(s.slug order by s.sort_order) as slugs,
             array_agg(s.name order by s.sort_order) as names
        from public.request_services rs
        join public.services s on s.id = rs.service_id
       where rs.request_id = r.id
    ) sv on true
   order by m.created_at desc;
end;
$$;

comment on function public.browse_requests is
  'The scholar-facing request board. SECURITY DEFINER because `requests` is '
  'owner-read-only under RLS; the return type cannot carry contact details.';

/** One request, in the same safe shape. */
create or replace function public.request_detail(p_id uuid)
returns public.request_card
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_card public.request_card;
begin
  select r.id, r.reference, r.title, r.audience, r.mode, r.times, r.desired_titles,
         r.learner_count, r.learner_gender,
         ci.name, st.name, co.name,
         r.budget_min_minor, r.budget_max_minor, r.budget_currency, r.budget_period,
         r.notes,
         coalesce(sv.slugs, '{}'), coalesce(sv.names, '{}'),
         r.application_count,
         exists (
           select 1 from public.request_applications ra
            where ra.request_id = r.id
              and ra.scholar_id = auth.uid()
              and ra.status <> 'withdrawn'
         ),
         r.created_at, r.expires_at, 1::bigint
    into v_card
    from public.requests r
    left join public.cities    ci on ci.id = r.city_id
    left join public.states    st on st.id = r.state_id
    left join public.countries co on co.id = r.country_id
    left join lateral (
      select array_agg(s.slug order by s.sort_order) as slugs,
             array_agg(s.name order by s.sort_order) as names
        from public.request_services rs
        join public.services s on s.id = rs.service_id
       where rs.request_id = r.id
    ) sv on true
   -- The seeker reads their own request through RLS, with every column. This
   -- path is for everyone else, and it only ever shows a live one.
   where r.id = p_id
     and r.status = 'open'
     and r.expires_at > now();

  return v_card;
end;
$$;

-- Signed-in scholars only. `anon` must never reach either of these: an
-- unauthenticated board would be a scrapeable list of families looking for
-- teachers, which is the opposite of what this product is for.
revoke execute on function public.browse_requests(
  text, text, text, text[], public.teaching_mode, public.time_of_day[],
  public.request_audience, int, int
) from public, anon;
grant execute on function public.browse_requests(
  text, text, text, text[], public.teaching_mode, public.time_of_day[],
  public.request_audience, int, int
) to authenticated;

revoke execute on function public.request_detail(uuid) from public, anon;
grant execute on function public.request_detail(uuid) to authenticated;

-- ─── Names on this rail ──────────────────────────────────────────────────────
-- 0029 did this for bookings. The same need arrives with applications: once a
-- scholar has pitched, both parties are entitled to know who they are talking
-- to and to nothing else on the row.
create or replace function public.application_counterparty_names()
returns table (user_id uuid, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id,
         coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(p.full_name), ''))
    from public.profiles p
   where p.deleted_at is null
     and p.id in (
       -- The scholars who applied to my requests …
       select ra.scholar_id
         from public.request_applications ra
         join public.requests r on r.id = ra.request_id
        where r.seeker_id = auth.uid()
       union
       -- … and the seekers whose requests I applied to.
       select r.seeker_id
         from public.request_applications ra
         join public.requests r on r.id = ra.request_id
        where ra.scholar_id = auth.uid()
     );
$$;

revoke execute on function public.application_counterparty_names() from public, anon;
grant execute on function public.application_counterparty_names() to authenticated;

-- ─── Expiry sweep ────────────────────────────────────────────────────────────
-- Called by the maintenance cron alongside the booking sweep.
create or replace function public.expire_stale_requests()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  update public.requests
     set status = 'expired'
   where status = 'open'
     and expires_at <= now();

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.expire_stale_requests() from public, anon, authenticated;
grant execute on function public.expire_stale_requests() to service_role;
