-- ═════════════════════════════════════════════════════════════════════════════
-- Transactional email outbox (0025)
--
-- The whole point of the outbox is that email becomes testable without a
-- network, so these tests exercise the rules that decide *whether* something is
-- sent — which is where the damage is:
--
--   too eager   — twenty emails for one conversation; a mail to an erased
--                 account, which bounces and costs the sending domain its
--                 reputation for every other user
--   too shy     — a scholar never hears about an enquiry
--   twice       — two concurrent cron runs claiming the same row
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

-- A high-water mark, so every assertion below counts only rows this test made.
-- Without it the suite passes on a freshly reset database and fails the moment
-- anyone exercises the app by hand — which is exactly how it first broke.
select
  (select id from public.profiles order by id limit 1) as u1,
  (select id from public.profiles order by id offset 1 limit 1) as u2,
  (select coalesce(max(id), 0) from public.email_outbox) as base
\gset

-- ─── Queueing ────────────────────────────────────────────────────────────────
insert into public.notifications (user_id, kind, title, body, url)
values (:'u1', 'booking_request', 'New enquiry', 'Someone asked about Tarawih', '/dashboard');

select is(
  (select count(*)::int from public.email_outbox
    where user_id = :'u1' and id > :'base'),
  1,
  'a notification queues exactly one email'
);

select is(
  (select subject from public.email_outbox where user_id = :'u1' and id > :'base'),
  'New enquiry',
  'the subject is the notification title — the email says what the app says'
);

select is(
  (select status from public.email_outbox where user_id = :'u1' and id > :'base'),
  'pending',
  'and it starts pending'
);

-- ─── The message cooldown ────────────────────────────────────────────────────
insert into public.notifications (user_id, kind, title) values (:'u1', 'message', 'New message');
insert into public.notifications (user_id, kind, title) values (:'u1', 'message', 'New message');
insert into public.notifications (user_id, kind, title) values (:'u1', 'message', 'New message');

select is(
  (select count(*)::int from public.email_outbox
    where user_id = :'u1' and kind = 'message' and id > :'base'),
  1,
  'a burst of messages produces one email, not one per message'
);

select is(
  (select count(*)::int from public.notifications
    where user_id = :'u1' and kind = 'message' and created_at > now() - interval '1 minute'),
  3,
  'while every message still produces its own in-app notification'
);

-- The cooldown is per kind, so an enquiry is never suppressed by chatter.
insert into public.notifications (user_id, kind, title)
values (:'u1', 'booking_update', 'Your enquiry was accepted');

select is(
  (select count(*)::int from public.email_outbox
    where user_id = :'u1' and kind = 'booking_update' and id > :'base'),
  1,
  'the cooldown applies to messages only — a booking update still emails'
);

-- ─── Exclusions ──────────────────────────────────────────────────────────────
update public.profiles set email_notifications = false where id = :'u2';
insert into public.notifications (user_id, kind, title) values (:'u2', 'review', 'A new review');

select is(
  (select count(*)::int from public.email_outbox where user_id = :'u2' and id > :'base'),
  0,
  'someone who has turned email off is not queued'
);

select is(
  (select count(*)::int from public.notifications
    where user_id = :'u2' and created_at > now() - interval '1 minute'),
  1,
  'but they still get the in-app notification — opting out of email is not opting out of Noor'
);

update public.profiles set email_notifications = true, suspended_at = now() where id = :'u2';
insert into public.notifications (user_id, kind, title) values (:'u2', 'review', 'Another review');

select is(
  (select count(*)::int from public.email_outbox where user_id = :'u2' and id > :'base'),
  0,
  'a suspended account is not emailed'
);

update public.profiles set suspended_at = null, deleted_at = now() where id = :'u2';
insert into public.notifications (user_id, kind, title) values (:'u2', 'system', 'Something');

select is(
  (select count(*)::int from public.email_outbox where user_id = :'u2' and id > :'base'),
  0,
  'an erased account is not emailed — its address is @deleted.invalid and would bounce'
);

update public.profiles set deleted_at = null where id = :'u2';

-- ─── Claiming ────────────────────────────────────────────────────────────────
set local role postgres;

-- Anything left pending from earlier manual use is taken out of scope first, so
-- the counts below describe this test's three rows and nothing else.
update public.email_outbox set status = 'sent', sent_at = now()
 where status = 'pending' and id <= :'base';

select is(
  (select count(*)::int from public.claim_email_batch(50)),
  3,
  'the drain claims every due row'
);

select is(
  (select count(*)::int from public.email_outbox where status = 'sending' and id > :'base'),
  3,
  'and marks them sending so a second run cannot take them'
);

select is(
  (select count(*)::int from public.claim_email_batch(50)),
  0,
  'a concurrent drain claims nothing — this is what stops a double send'
);

select ok(
  (select bool_and(attempts = 1) from public.email_outbox
    where status = 'sending' and id > :'base'),
  'claiming counts as an attempt, so a crash mid-send cannot retry forever'
);

-- ─── Outcomes ────────────────────────────────────────────────────────────────
select id as first_id from public.email_outbox where id > :'base' order by id limit 1 \gset

select public.mark_email_sent(:'first_id'::bigint);

select is(
  (select status from public.email_outbox where id = :'first_id'),
  'sent',
  'a delivered email is marked sent'
);

select id as second_id from public.email_outbox
 where id > :'base' order by id offset 1 limit 1 \gset

select public.mark_email_failed(:'second_id'::bigint, 'connection refused');

select ok(
  (select status = 'pending' and send_after > now() and last_error is not null
     from public.email_outbox where id = :'second_id'),
  'a failure goes back to pending with a backoff and the reason recorded'
);

select * from finish();
rollback;
