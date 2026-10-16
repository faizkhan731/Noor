-- ═════════════════════════════════════════════════════════════════════════════
-- 0045 · The unanswered-enquiry nudges (docs/03 UF-1)
--
-- "Failure branch that matters most: scholar never replies. Mitigations: 48h
-- auto-nudge to scholar, 72h 'suggest 3 similar scholars' email to seeker."
-- Both were planned in M1 and neither existed: an enquiry nobody answered sat in
-- silence for fourteen days and then expired (0020).
--
--   48h — the scholar is reminded, once, in-app and by email.
--   72h — the seeker is told, once, and shown three other scholars who offer the
--         same service (same city or online, verified first).
--
-- ── Why a marker table and not two columns on `bookings` ─────────────────────
--
-- `bookings` is table-level UPDATE for `authenticated`, policed by
-- `bookings_party_update` (0006) — a party may write any column of their own
-- booking. A `seeker_nudged_at` column would therefore be writable by the
-- *scholar*, who could stamp it and quietly stop the platform from pointing the
-- seeker at their competitors. A marker the parties cannot reach removes that
-- question rather than answering it with a column grant someone later widens.
--
-- ── Why "once" holds under overlapping cron runs ─────────────────────────────
--
-- The primary key is `(booking_id, kind)` and every marker is written with
-- `insert … on conflict do nothing … returning`. Two concurrent runs that both
-- select the same booking serialise on the key: the second waits for the first
-- to commit, then inserts nothing, gets no row back, and so notifies nobody.
-- The marker and the notification commit in the same statement (48h) or the same
-- function call (72h), so there is no window where one exists without the other.
--
-- ── Who chooses the 72h suggestions ──────────────────────────────────────────
--
-- The application, through `search_scholars()` — the same public read path and
-- the same ranking search uses, so maslak and madhhab cannot enter it (PRD TS-4)
-- and nothing here becomes a second, unaudited ranking surface. The database
-- decides *which bookings are due* and *that they are notified exactly once*;
-- `record_seeker_nudge()` re-checks due-ness itself, so a caller cannot use it
-- to message a seeker about a booking that has since been answered.
-- ═════════════════════════════════════════════════════════════════════════════

create table public.booking_nudges (
  booking_id uuid not null references public.bookings(id) on delete cascade,
  kind       text not null
               check (kind in ('scholar_reply_48h', 'seeker_alternatives_72h')),
  sent_at    timestamptz not null default now(),
  primary key (booking_id, kind)
);

comment on table public.booking_nudges is
  'One row per reminder sent about an unanswered enquiry. The primary key is the '
  'idempotency guarantee: a reminder can be sent at most once per booking. '
  'Server-only — see migration 0045.';

alter table public.booking_nudges enable row level security;

-- No policy, deliberately, like `email_outbox` (0025): only the maintenance cron
-- touches this table, as service_role, which bypasses RLS. RLS stays enabled so
-- the default for every client role is deny. Listed in the documented
-- service-role-only set in supabase/tests/rls_coverage.test.sql.
grant select, insert, update on public.booking_nudges to service_role;

-- ─── 48h · remind the scholar ────────────────────────────────────────────────
-- One statement: claim the markers, then notify for exactly the markers this
-- call claimed. `expires_at > now()` is belt and braces — the cron expires stale
-- bookings first, so a pending row past its window should not exist here.
create or replace function public.nudge_pending_scholars(
  p_after interval default interval '48 hours'
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int := 0;
begin
  with claimed as (
    insert into public.booking_nudges (booking_id, kind)
    select b.id, 'scholar_reply_48h'
      from public.bookings b
     where b.status = 'pending'
       and b.created_at <= now() - p_after
       and b.expires_at > now()
    on conflict (booking_id, kind) do nothing
    returning booking_id
  ), notified as (
    insert into public.notifications (user_id, kind, title, body, url, data)
    select b.scholar_id,
           'booking_update',
           'An enquiry is waiting for your reply',
           -- The seeker's display name only — the same thing the scholar already
           -- sees on the enquiry. Nothing that could carry a phone or an email
           -- reaches the notification or the email it queues (PRD TS-1).
           coalesce(
             case when p.deleted_at is null
                  then coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(p.full_name), ''))
             end,
             'A seeker'
           )
             || ' is still waiting for a reply about ' || sv.name
             || ' (enquiry ' || b.reference || '). Accepting or declining both help — '
             || 'either answer lets them plan, and your response rate is shown on your profile.',
           '/dashboard/requests/' || b.id::text,
           jsonb_build_object('reason', 'reply_nudge')
      from claimed c
      join public.bookings b  on b.id = c.booking_id
      join public.services sv on sv.id = b.service_id
      left join public.profiles p on p.id = b.seeker_id
    returning 1
  )
  select count(*) into v_count from notified;

  return v_count;
end;
$$;

revoke execute on function public.nudge_pending_scholars(interval) from public, anon, authenticated;
grant execute on function public.nudge_pending_scholars(interval) to service_role;

comment on function public.nudge_pending_scholars(interval) is
  'Reminds the scholar once about each enquiry still pending after p_after (48h). '
  'Idempotent via booking_nudges. service_role only — run by /api/cron/maintenance.';

-- ─── 72h · which seekers are due ─────────────────────────────────────────────
-- Read-only selection, so pgTAP can assert it directly: pending, old enough, not
-- expired, not already sent. The return type is names and ids — the scholar's
-- name is public on their profile; nothing here can express a phone or email.
create or replace function public.seeker_nudges_due(
  p_after interval default interval '72 hours',
  p_limit int default 50
)
returns table (
  booking_id   uuid,
  reference    text,
  seeker_id    uuid,
  scholar_id   uuid,
  scholar_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id,
         b.reference,
         b.seeker_id,
         b.scholar_id,
         coalesce(case when p.deleted_at is null then nullif(btrim(p.full_name), '') end,
                  'The scholar')
    from public.bookings b
    left join public.profiles p on p.id = b.scholar_id
   where b.status = 'pending'
     and b.created_at <= now() - p_after
     and b.expires_at > now()
     and not exists (
       select 1 from public.booking_nudges n
        where n.booking_id = b.id and n.kind = 'seeker_alternatives_72h'
     )
   order by b.created_at, b.id
   limit least(greatest(p_limit, 1), 200);
$$;

revoke execute on function public.seeker_nudges_due(interval, int) from public, anon, authenticated;
grant execute on function public.seeker_nudges_due(interval, int) to service_role;

-- ─── 72h · send it, at most once ─────────────────────────────────────────────
-- The recipient is read from the booking, never taken from the caller, and the
-- due-ness test is repeated inside the claiming INSERT: a booking answered
-- between `seeker_nudges_due()` and this call claims nothing and sends nothing.
create or replace function public.record_seeker_nudge(
  p_booking_id uuid,
  p_title      text,
  p_body       text,
  p_url        text,
  p_data       jsonb default '{}'::jsonb,
  p_after      interval default interval '72 hours'
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claimed uuid;
begin
  insert into public.booking_nudges (booking_id, kind)
  select b.id, 'seeker_alternatives_72h'
    from public.bookings b
   where b.id = p_booking_id
     and b.status = 'pending'
     and b.created_at <= now() - p_after
     and b.expires_at > now()
  on conflict (booking_id, kind) do nothing
  returning booking_id into v_claimed;

  if v_claimed is null then
    return false;
  end if;

  insert into public.notifications (user_id, kind, title, body, url, data)
  select b.seeker_id, 'booking_update', p_title, p_body, p_url,
         coalesce(p_data, '{}'::jsonb) || jsonb_build_object('reason', 'alternatives_nudge')
    from public.bookings b
   where b.id = v_claimed;

  return true;
end;
$$;

revoke execute on function public.record_seeker_nudge(uuid, text, text, text, jsonb, interval)
  from public, anon, authenticated;
grant execute on function public.record_seeker_nudge(uuid, text, text, text, jsonb, interval)
  to service_role;

comment on function public.record_seeker_nudge(uuid, text, text, text, jsonb, interval) is
  'Sends the 72h "similar scholars" notification to the booking''s seeker exactly once. '
  'Returns false when the booking is no longer due or was already nudged.';
