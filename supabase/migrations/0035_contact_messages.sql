-- ═════════════════════════════════════════════════════════════════════════════
-- 0035 · Contact messages
-- Source of truth: docs/04-data-model.md §16
--
-- C11 ("Contact form with rate limit + honeypot + Turnstile") is a **P0** feature
-- scheduled for M1. `submitContactForm` has been specified in docs/08 §3 since
-- the plan was written and the `contact` rate-limit bucket (3/h/ip) has existed in
-- `lib/rate-limit` and docs/08 §6 the whole time. What never existed was anywhere
-- to put a message, so `/contact` shipped a form with a permanently `disabled`
-- submit button and a line of copy apologising for it — while the same page
-- advertised a safeguarding channel "read the same day".
--
-- That combination is the reason this is not a cosmetic gap. A parent who reads
-- "Safeguarding concern — these go to a restricted queue and are read the same
-- day", types out what happened, and finds the button dead is a safeguarding
-- failure, not a missing feature.
--
-- ── Why a table rather than sending an email ──────────────────────────────────
--
-- The email path in this app is an outbox drained by cron (§14), and the outbox is
-- keyed on `notifications.user_id` — a real account. A message from a stranger has
-- no account, so it cannot ride that rail directly. Committing a row and letting a
-- trigger fan a *notification* out to staff puts it back on the existing rail: the
-- staff notification is what becomes an email, and the request path never waits on
-- Resend. It also means a message survives a Resend outage, which is the whole
-- argument of §14 applied to the one inbound channel we had left off it.
--
-- ── There is deliberately no client write path ────────────────────────────────
--
-- No INSERT policy and no INSERT grant, for `anon` or for `authenticated`. An
-- `anon` insert policy would let anyone POST straight to PostgREST and skip both
-- the rate limit and the Turnstile check — the two things that stop a contact form
-- being a spam relay. Writes come only from `submitContactForm`, which runs
-- through `createAction()` and uses the service-role client because the actor here
-- is by definition not a user.
--
-- ── Retention, and why erasure does not reach this table ──────────────────────
--
-- There is no FK to `profiles`, on purpose. This is correspondence *with* Noor
-- from someone who may well have no account, in the same category as `reports`,
-- which 0024 already documents as retained ("safeguarding material is never erased
-- on request"). Keying it to an account would create the expectation that closing
-- an account deletes a safeguarding disclosure, which is the opposite of what the
-- carve-out on /safeguarding promises. `erase_account()` is therefore untouched.
-- ═════════════════════════════════════════════════════════════════════════════

create table public.contact_messages (
  id          uuid primary key default gen_random_uuid(),

  -- Mirrors the options on /contact. A CHECK rather than an enum: the list is
  -- presentational and will change with the support model, and widening a CHECK is
  -- a one-line migration where widening an enum used in a policy is not.
  topic       text not null
                check (topic in ('support', 'safeguarding', 'verification', 'press')),

  name        text not null check (length(btrim(name)) between 1 and 120),
  -- Not `unique`: the same person may legitimately write twice, and a unique
  -- violation on a support form is a dead end for the sender.
  email       text not null check (position('@' in email) > 1 and length(email) <= 254),
  message     text not null check (length(btrim(message)) between 10 and 4000),

  -- Salted hash only. docs/04 §5 is explicit that raw IPs are never stored; this
  -- is the same value `hashIdentifier()` feeds the rate limiter, so a persistent
  -- abuser can be recognised across submissions without us holding an address.
  ip_hash     text,
  user_agent  text,

  -- Reuses the report lifecycle rather than inventing a parallel one: the states a
  -- support message moves through are the states a report moves through, and one
  -- vocabulary means one set of moderation UI.
  status      public.report_status not null default 'open',
  handled_by  uuid references public.profiles(id) on delete set null,
  handled_at  timestamptz,
  resolution  text,
  created_at  timestamptz not null default now()
);

comment on table public.contact_messages is
  'Inbound messages from the public contact form (PRD C11). No client write path: '
  'inserts come only from submitContactForm via the service-role client, so the '
  'rate limit and Turnstile check cannot be bypassed by calling PostgREST.';

comment on column public.contact_messages.ip_hash is
  'Salted SHA-256 of the sender IP, never the address itself (docs/04 §5).';

-- Partial index on the working set, matching `reports_open_ix`: the queue query is
-- always "open, oldest first", and the closed rows are the ones that accumulate.
create index contact_messages_open_ix
  on public.contact_messages (created_at)
  where status = 'open';

-- ─── RLS ─────────────────────────────────────────────────────────────────────
alter table public.contact_messages enable row level security;

-- Same partition as `reports_read`, for the same reason and stated on the same
-- page: a safeguarding message is visible to `admin` only, never to `moderator`.
-- Enforced here rather than by hiding a link, so /contact's promise of a
-- "restricted queue" is true of the database and not just of the copy.
create policy contact_messages_staff_read on public.contact_messages
  for select to authenticated
  using (
    (public.is_staff() and topic <> 'safeguarding')
    or public.is_admin()
  );

create policy contact_messages_staff_update on public.contact_messages
  for update to authenticated
  using (
    (public.is_staff() and topic <> 'safeguarding')
    or public.is_admin()
  )
  with check (
    (public.is_staff() and topic <> 'safeguarding')
    or public.is_admin()
  );

-- ─── Grants ──────────────────────────────────────────────────────────────────
-- RLS and GRANT are two gates and both are required (0010). SELECT and UPDATE
-- only: there is no INSERT grant for any client role, which is what makes the
-- action the sole write path. `rls_coverage.test.sql` asserts that a table with an
-- `authenticated` SELECT policy also carries the matching grant.
grant select, update on table public.contact_messages to authenticated;

-- ─── Staff hear about it ─────────────────────────────────────────────────────
-- Recipients resolved from `user_roles` rather than a hardcoded list, exactly as
-- `notify_admins_of_new_scholar()` does, so adding an admin next month needs no
-- migration. The notification is also what produces the email: the AFTER INSERT
-- trigger on `notifications` (0025) queues one per recipient in the same
-- transaction.
create or replace function public.notify_staff_of_contact_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_safeguarding boolean := new.topic = 'safeguarding';
begin
  insert into public.notifications (user_id, kind, title, body, url, data)
  select ur.user_id,
         'system',
         case when v_safeguarding
              then 'Safeguarding message via the contact form'
              else 'New contact message: ' || new.topic
         end,
         -- Truncated: the notification is a prompt to go and read it, and the
         -- body of this row becomes the body of an email (§14). A 4 000-character
         -- support message does not belong in either.
         left(btrim(new.message), 240)
           || case when length(btrim(new.message)) > 240 then '…' else '' end,
         '/admin/messages',
         jsonb_build_object('contactMessageId', new.id, 'topic', new.topic)
    from public.user_roles ur
   -- The read policy hides safeguarding rows from moderators, so notifying them
   -- would announce the existence of a message they cannot open — which is the
   -- partition leaking through the notification instead of the table.
   where ur.role = 'admin'
      or (ur.role = 'moderator' and not v_safeguarding);

  return null;
end;
$$;

comment on function public.notify_staff_of_contact_message is
  'Fans a contact message out to staff as notifications, which the 0025 outbox '
  'trigger then turns into email. Moderators are skipped for safeguarding topics '
  'so the admin-only partition does not leak through the notification.';

create trigger contact_messages_notify_staff
  after insert on public.contact_messages
  for each row execute function public.notify_staff_of_contact_message();
