-- ═════════════════════════════════════════════════════════════════════════════
-- 0005 · Messaging, notifications, moderation, ops tables
-- Source of truth: docs/04-data-model.md §8
-- ═════════════════════════════════════════════════════════════════════════════

create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  booking_id      uuid unique references public.bookings(id) on delete cascade,
  last_message_at timestamptz,
  created_at      timestamptz not null default now()
);

create table public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  last_read_at    timestamptz,
  primary key (conversation_id, user_id)
);
create index conversation_participants_user_ix on public.conversation_participants (user_id);

create table public.messages (
  id              bigserial primary key,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid not null references public.profiles(id) on delete cascade,
  body            text not null check (length(body) between 1 and 4000),
  -- Contact patterns are stripped from the body before acceptance, and the flag
  -- records that we did so, so the UI can explain the gap rather than look broken.
  redacted        boolean not null default false,
  created_at      timestamptz not null default now()
);
create index messages_conv_ix on public.messages (conversation_id, created_at desc);

create table public.notifications (
  id      bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind    public.notification_kind not null,
  title   text not null,
  body    text,
  url     text,
  data    jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
-- Partial index: the unread badge is the hottest read in the app.
create index notifications_unread_ix on public.notifications (user_id, created_at desc)
  where read_at is null;

create table public.bookmarks (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  scholar_id uuid not null references public.scholars(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, scholar_id)
);

create table public.saved_searches (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles(id) on delete cascade,
  label            text,
  query            jsonb not null,
  notify           boolean not null default true,
  last_notified_at timestamptz,
  created_at       timestamptz not null default now()
);

create table public.reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid references public.profiles(id) on delete set null,
  subject_type text not null check (subject_type in ('scholar', 'review', 'message', 'booking', 'profile')),
  subject_id   text not null,
  reason       text not null,
  details      text,
  -- Partitions the queue: safeguarding reports are visible to `admin` only,
  -- never to `moderator`. Enforced by RLS (0006), not by hiding a nav link.
  is_safeguarding boolean not null default false,
  status       public.report_status not null default 'open',
  handled_by   uuid references public.profiles(id) on delete set null,
  handled_at   timestamptz,
  resolution   text,
  created_at   timestamptz not null default now()
);
create index reports_open_ix on public.reports (created_at) where status = 'open';

create table public.testimonials (
  id           uuid primary key default gen_random_uuid(),
  author_name  text not null,
  author_role  text,
  author_city  text,
  avatar_url   text,
  quote        text not null check (length(quote) <= 600),
  rating       smallint check (rating between 1 and 5),
  is_published boolean not null default false,
  sort_order   int not null default 0,
  created_at   timestamptz not null default now()
);

create table public.audit_log (
  id           bigserial primary key,
  actor_id     uuid references public.profiles(id) on delete set null,
  action       text not null,
  subject_type text,
  subject_id   text,
  before       jsonb,
  after        jsonb,
  ip           inet,
  user_agent   text,
  created_at   timestamptz not null default now()
);
create index audit_log_subject_ix on public.audit_log (subject_type, subject_id, created_at desc);

-- Postgres-backed rate limiter (docs/05 D7). No Redis dependency at launch;
-- swapping in Upstash is one binding change behind the RateLimiter interface.
create table public.rate_limits (
  bucket       text not null,
  identifier   text not null,   -- 'user:<uuid>' or a salted IP hash, never a raw IP
  window_start timestamptz not null,
  count        int not null default 0,
  primary key (bucket, identifier, window_start)
);
create index rate_limits_sweep_ix on public.rate_limits (window_start);

create table public.newsletter_subscribers (
  id           uuid primary key default gen_random_uuid(),
  email        text unique not null,
  confirmed_at timestamptz,          -- double opt-in: null until confirmed
  token        uuid not null default gen_random_uuid(),
  created_at   timestamptz not null default now()
);
