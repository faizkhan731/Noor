-- ═════════════════════════════════════════════════════════════════════════════
-- 0004 · Bookings and reviews
-- Source of truth: docs/04-data-model.md §7–8
-- ═════════════════════════════════════════════════════════════════════════════

create table public.bookings (
  id        uuid primary key default gen_random_uuid(),
  reference text unique not null
    default ('NR-' || upper(substr(md5(gen_random_uuid()::text), 1, 8))),

  seeker_id  uuid not null references public.profiles(id) on delete cascade,
  scholar_id uuid not null references public.scholars(id) on delete cascade,
  service_id int  not null references public.services(id),

  status public.booking_status not null default 'pending',
  mode   public.teaching_mode not null default 'online',

  starts_on      date,
  ends_on        date,
  preferred_time time,
  timezone       text not null default 'Asia/Kolkata',

  budget_min_minor    bigint check (budget_min_minor >= 0),
  budget_max_minor    bigint,
  agreed_amount_minor bigint check (agreed_amount_minor >= 0),
  currency            char(3) not null default 'INR',
  rate_period         public.rate_period,

  message         text check (length(message) <= 2000),
  seeker_city_id  int references public.cities(id) on delete set null,
  decline_reason  text,
  cancel_reason   text,
  cancelled_by    uuid references public.profiles(id) on delete set null,

  -- Set by the transition trigger when status → accepted. Until then neither
  -- party can see the other's phone or email (PRD TS-1).
  contact_unlocked_at timestamptz,
  responded_at        timestamptz,   -- feeds response_rate and the 48h nudge
  completed_at        timestamptz,
  expires_at          timestamptz not null default now() + interval '14 days',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  -- Calendar day of creation, pinned to UTC.
  -- `created_at::date` cannot be indexed: the timestamptz→date cast reads the
  -- session TimeZone GUC and is therefore only STABLE, not IMMUTABLE. Fixing the
  -- zone with AT TIME ZONE makes it immutable and index-able, and — more
  -- importantly — makes the dedupe window mean the same thing for every user
  -- regardless of the timezone their session happens to be in.
  created_on date generated always as (((created_at at time zone 'UTC')::date)) stored,

  constraint booking_not_self check (seeker_id <> scholar_id),
  constraint booking_dates_ordered check (ends_on is null or starts_on is null or ends_on >= starts_on),
  constraint budget_range_ordered check (
    budget_min_minor is null or budget_max_minor is null or budget_max_minor >= budget_min_minor
  )
);

create trigger bookings_touch
  before update on public.bookings
  for each row execute function public.touch_updated_at();

create index bookings_scholar_ix on public.bookings (scholar_id, status, created_at desc);
create index bookings_seeker_ix  on public.bookings (seeker_id,  status, created_at desc);
create index bookings_expiry_ix  on public.bookings (expires_at) where status = 'pending';

-- Idempotency for the enquiry composer: a double-tap on a flaky mobile
-- connection must not create two enquiries for the same pairing on the same day.
--
-- Scoped to live statuses only, so a *declined* enquiry can be re-sent — a
-- seeker who was turned down in the morning is not locked out until midnight.
-- createBooking() maps SQLSTATE 23505 here to a friendly CONFLICT rather than
-- letting a constraint violation reach the user.
create unique index bookings_dedupe_ix
  on public.bookings (seeker_id, scholar_id, service_id, created_on)
  where status in ('pending', 'accepted', 'confirmed');

create table public.booking_events (
  id          bigserial primary key,
  booking_id  uuid not null references public.bookings(id) on delete cascade,
  actor_id    uuid references public.profiles(id) on delete set null,
  from_status public.booking_status,
  to_status   public.booking_status not null,
  note        text,
  created_at  timestamptz not null default now()
);
create index booking_events_booking_ix on public.booking_events (booking_id, created_at);

-- ─── Transition guard ────────────────────────────────────────────────────────
-- The state machine lives in the database. No client, action, or future service
-- can produce an illegal state, and the audit row is written unconditionally.
create or replace function public.enforce_booking_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  allowed public.booking_status[];
begin
  if new.status = old.status then
    return new;
  end if;

  allowed := case old.status
    when 'pending'     then array['accepted','declined','cancelled','expired']::public.booking_status[]
    when 'accepted'    then array['confirmed','cancelled']::public.booking_status[]
    when 'confirmed'   then array['in_progress','completed','cancelled','no_show']::public.booking_status[]
    when 'in_progress' then array['completed','cancelled','no_show']::public.booking_status[]
    else array[]::public.booking_status[]
  end;

  if not (new.status = any (allowed)) then
    raise exception 'illegal booking transition % -> %', old.status, new.status
      using errcode = '23514';
  end if;

  if new.status = 'accepted' and new.contact_unlocked_at is null then
    new.contact_unlocked_at := now();
  end if;

  if new.status in ('accepted', 'declined') and old.responded_at is null then
    new.responded_at := now();
  end if;

  if new.status = 'completed' and new.completed_at is null then
    new.completed_at := now();
  end if;

  return new;
end;
$$;

create trigger bookings_enforce_transition
  before update of status on public.bookings
  for each row execute function public.enforce_booking_transition();

create or replace function public.log_booking_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.booking_events (booking_id, actor_id, from_status, to_status)
    values (new.id, (select auth.uid()), null, new.status);
  elsif new.status is distinct from old.status then
    insert into public.booking_events (booking_id, actor_id, from_status, to_status)
    values (new.id, (select auth.uid()), old.status, new.status);
  end if;
  return null;
end;
$$;

create trigger bookings_log_event
  after insert or update of status on public.bookings
  for each row execute function public.log_booking_event();

-- ─── Reviews ─────────────────────────────────────────────────────────────────
-- One review per booking, enforced by UNIQUE NOT NULL. Combined with the RLS
-- insert policy (0006) that re-checks the booking is completed and owned by the
-- author, a review with no engagement behind it is structurally impossible.
create table public.reviews (
  id         uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  scholar_id uuid not null references public.scholars(id) on delete cascade,
  author_id  uuid not null references public.profiles(id) on delete cascade,

  rating        smallint not null check (rating between 1 and 5),
  knowledge     smallint check (knowledge between 1 and 5),
  punctuality   smallint check (punctuality between 1 and 5),
  communication smallint check (communication between 1 and 5),
  conduct       smallint check (conduct between 1 and 5),

  title text check (length(title) <= 120),
  body  text check (length(body) <= 2000),

  scholar_reply text check (length(scholar_reply) <= 2000),
  replied_at    timestamptz,

  is_hidden     boolean not null default false,
  hidden_reason text,
  created_at    timestamptz not null default now()
);
create index reviews_scholar_ix on public.reviews (scholar_id, created_at desc) where not is_hidden;
