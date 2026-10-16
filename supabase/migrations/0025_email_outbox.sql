-- ═════════════════════════════════════════════════════════════════════════════
-- 0025 · Transactional email, via an outbox
--
-- Deferred since M6, and the gap it leaves is not cosmetic: a marketplace whose
-- notifications only exist inside the app is one nobody comes back to. A scholar
-- learns about an enquiry when they next happen to log in, which for most people
-- is never.
--
-- ── Why an outbox and not a send ─────────────────────────────────────────────
--
-- Three shapes were available:
--
--   1. Send inline from each action. Seven call sites today, more later, every
--      one of them doing network I/O inside a request. A slow Resend response
--      slows the booking; a failed one has to be swallowed or it fails the
--      booking. Neither is acceptable.
--   2. Send from a trigger with pg_net. Network calls inside a transaction, with
--      failures invisible and untestable.
--   3. **Write a row in the same transaction, drain it out of band.**
--
-- Three wins on every axis that matters here: the email cannot be lost (it is
-- committed with the notification that caused it), the request path never waits
-- on Cloudflare or Resend, failures are retryable with a record of why, and the
-- whole thing is testable in pgTAP without a network.
--
-- It also collapses seven call sites to one trigger. A new notification kind
-- gets email without anyone remembering to add it.
--
-- ── What does not get emailed ────────────────────────────────────────────────
--
-- Everything except `message`, which is rate-limited to one email per recipient
-- per 30 minutes. A conversation is a burst of notifications; emailing each one
-- turns a useful signal into a reason to filter us into a folder. The first
-- message wakes you, the next twenty do not.
--
-- Never queued at all: recipients who have turned email off, suspended accounts,
-- and erased ones. An erased account's address is `@deleted.invalid` (0024) —
-- sending there would bounce every time and damage the sending domain's
-- reputation for everyone else.
-- ═════════════════════════════════════════════════════════════════════════════

alter table public.profiles
  add column email_notifications boolean not null default true;

comment on column public.profiles.email_notifications is
  'Opt-out for notification email. Transactional-only; there is no marketing send.';

create table public.email_outbox (
  id              bigserial primary key,
  -- Cascades: an erased account's queued mail goes with it, rather than being
  -- delivered after the fact to an address that no longer belongs to anyone.
  notification_id bigint references public.notifications(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  kind            public.notification_kind not null,

  subject         text not null check (length(btrim(subject)) between 1 and 200),
  body            text,
  url             text,

  status          text not null default 'pending'
                    check (status in ('pending', 'sending', 'sent', 'failed')),
  attempts        int  not null default 0,
  last_error      text,
  -- Also the backoff mechanism: a failed attempt pushes this forward.
  send_after      timestamptz not null default now(),
  sent_at         timestamptz,
  created_at      timestamptz not null default now()
);

-- The drain's only query: due, pending, oldest first.
create index email_outbox_due_ix on public.email_outbox (send_after, id)
  where status = 'pending';

-- Answers the `message` cooldown question without scanning the table.
create index email_outbox_recent_ix on public.email_outbox (user_id, kind, created_at desc);

alter table public.email_outbox enable row level security;

-- No policy, deliberately: nobody reads this table through PostgREST. It is
-- reached only by the drain, which runs as service_role and bypasses RLS. RLS is
-- still enabled so the default is deny rather than "we forgot".
grant select, insert, update on public.email_outbox to service_role;
grant usage, select on sequence public.email_outbox_id_seq to service_role;

-- ─── Queueing ────────────────────────────────────────────────────────────────
create or replace function public.queue_notification_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean;
begin
  -- One query for all three exclusions. `deleted_at` matters most: 0024 leaves
  -- an anonymous tombstone whose address is @deleted.invalid.
  select p.email_notifications and p.deleted_at is null and p.suspended_at is null
    into v_ok
    from public.profiles p
   where p.id = new.user_id;

  if not coalesce(v_ok, false) then
    return null;
  end if;

  -- Conversation bursts collapse to one email per half hour.
  if new.kind = 'message' and exists (
    select 1 from public.email_outbox o
     where o.user_id = new.user_id
       and o.kind = 'message'
       and o.created_at > now() - interval '30 minutes'
  ) then
    return null;
  end if;

  insert into public.email_outbox (notification_id, user_id, kind, subject, body, url)
  values (new.id, new.user_id, new.kind, new.title, new.body, new.url);

  return null;
end;
$$;

-- AFTER, so a failure here can never roll back the notification itself: the
-- in-app record is the primary channel and email is the courtesy.
create trigger notifications_queue_email
  after insert on public.notifications
  for each row execute function public.queue_notification_email();

-- ─── Draining ────────────────────────────────────────────────────────────────
-- `for update skip locked` is the whole reason this is a function rather than a
-- select in the route: two overlapping cron invocations must not both claim the
-- same row and send the same email twice.
create or replace function public.claim_email_batch(p_limit int default 25)
returns table (
  id      bigint,
  email   text,
  kind    public.notification_kind,
  subject text,
  body    text,
  url     text,
  attempts int
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with claimed as (
    update public.email_outbox o
       set status = 'sending',
           attempts = o.attempts + 1
     where o.id in (
       select o2.id
         from public.email_outbox o2
        where o2.status = 'pending'
          and o2.send_after <= now()
        order by o2.id
        limit least(greatest(p_limit, 1), 100)
        for update skip locked
     )
    returning o.id, o.user_id, o.kind, o.subject, o.body, o.url, o.attempts
  )
  select c.id, u.email::text, c.kind, c.subject, c.body, c.url, c.attempts
    from claimed c
    join auth.users u on u.id = c.user_id
   -- Belt and braces. The trigger already excludes erased accounts, but an
   -- erasure can happen between queueing and draining.
   where u.email not like '%@deleted.invalid'
     and u.banned_until is null;
end;
$$;

revoke execute on function public.claim_email_batch(int) from public, anon, authenticated;
grant execute on function public.claim_email_batch(int) to service_role;

create or replace function public.mark_email_sent(p_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.email_outbox
     set status = 'sent', sent_at = now(), last_error = null
   where id = p_id;
$$;

create or replace function public.mark_email_failed(p_id bigint, p_error text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempts int;
begin
  select attempts into v_attempts from public.email_outbox where id = p_id;

  -- Five attempts with exponential backoff — roughly a minute, then four, then
  -- sixteen. Beyond that the address is probably wrong rather than the service
  -- temporarily down, and retrying a bad address is how a sending domain gets
  -- itself blocked.
  if coalesce(v_attempts, 0) >= 5 then
    update public.email_outbox
       set status = 'failed', last_error = left(p_error, 500)
     where id = p_id;
  else
    update public.email_outbox
       set status = 'pending',
           last_error = left(p_error, 500),
           send_after = now() + make_interval(secs => power(4, coalesce(v_attempts, 1))::int * 15)
     where id = p_id;
  end if;
end;
$$;

-- A permanent failure: an unconfigured key, a rejected address, an unverified
-- sending domain. Distinct from `mark_email_failed` because retrying will not
-- help, and leaving it cycling through backoffs makes the queue look busy while
-- achieving nothing.
create or replace function public.mark_email_abandoned(p_id bigint, p_error text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.email_outbox
     set status = 'failed', last_error = left(p_error, 500)
   where id = p_id;
$$;

revoke execute on function public.mark_email_abandoned(bigint, text)
  from public, anon, authenticated;
grant execute on function public.mark_email_abandoned(bigint, text) to service_role;

revoke execute on function public.mark_email_sent(bigint) from public, anon, authenticated;
revoke execute on function public.mark_email_failed(bigint, text) from public, anon, authenticated;
grant execute on function public.mark_email_sent(bigint) to service_role;
grant execute on function public.mark_email_failed(bigint, text) to service_role;
