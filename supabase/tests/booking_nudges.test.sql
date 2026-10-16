-- ═════════════════════════════════════════════════════════════════════════════
-- Unanswered-enquiry nudges (0045, docs/03 UF-1)
--
-- The two reminders are only worth sending if they are sent exactly once, to the
-- right person, about the right bookings. Each assertion below is a way they
-- could go wrong without anyone noticing:
--
--   * selection — only `pending`, only past the threshold, never an expired or
--     answered enquiry
--   * idempotency — a second (or overlapping) cron run notifies nobody again
--   * routing — the 48h reminder reaches the scholar, the 72h one the seeker,
--     and the recipient is read from the booking, not from the caller
--   * email preference — the outbox trigger (0025) still decides the email
--   * reach — no client role can read the markers or call the functions
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

-- ─── Fixtures ────────────────────────────────────────────────────────────────
-- A seeker who is not a scholar, and two scholars: one who wants email and one
-- who has turned it off.
select '33333333-3333-4333-8333-333333333301'::uuid as seeker_id,
       '11111111-1111-4111-8111-111111111101'::uuid as scholar_id,
       '11111111-1111-4111-8111-111111111107'::uuid as quiet_scholar_id
\gset

update public.profiles set email_notifications = true  where id = :'scholar_id';
update public.profiles set email_notifications = false where id = :'quiet_scholar_id';
update public.profiles set email_notifications = true  where id = :'seeker_id';

-- Distinct services (and so distinct dedupe keys) per booking.
insert into public.bookings (seeker_id, scholar_id, service_id, message, created_at)
values (:'seeker_id', :'scholar_id', 2, 'NUDGE-TEST fresh enquiry, one hour old', now() - interval '1 hour')
returning id as b_fresh \gset

insert into public.bookings (seeker_id, scholar_id, service_id, message, created_at)
values (:'seeker_id', :'scholar_id', 3, 'NUDGE-TEST pending for forty-nine hours', now() - interval '49 hours')
returning id as b_49 \gset

insert into public.bookings (seeker_id, scholar_id, service_id, message, created_at)
values (:'seeker_id', :'scholar_id', 8, 'NUDGE-TEST pending for seventy-three hours', now() - interval '73 hours')
returning id as b_73 \gset

insert into public.bookings (seeker_id, scholar_id, service_id, message, created_at)
values (:'seeker_id', :'quiet_scholar_id', 9, 'NUDGE-TEST quiet scholar, fifty hours', now() - interval '50 hours')
returning id as b_quiet \gset

-- Old enough for both, but answered: declined from pending.
insert into public.bookings (seeker_id, scholar_id, service_id, message, created_at)
values (:'seeker_id', :'quiet_scholar_id', 10, 'NUDGE-TEST declined after eighty hours', now() - interval '80 hours')
returning id as b_declined \gset
update public.bookings set status = 'declined', decline_reason = 'unavailable' where id = :'b_declined';

-- Old enough for both, still `pending`, but past its reply window — the cron
-- expires these first; the nudge must not reach one that slipped through.
insert into public.bookings (seeker_id, scholar_id, service_id, message, created_at, expires_at)
values (:'seeker_id', :'scholar_id', 2, 'NUDGE-TEST past its window, not yet expired',
        now() - interval '15 days', now() - interval '1 day')
returning id as b_lapsed \gset

-- ─── 48h · the scholar reminder ──────────────────────────────────────────────
select col_is_pk('public', 'booking_nudges', array['booking_id', 'kind'],
  'booking_nudges is keyed on (booking_id, kind) — the at-most-once guarantee');

select ok(public.nudge_pending_scholars() >= 3, 'the first run reports the reminders it sent');

select set_eq(
  format($$ select booking_id from public.booking_nudges
             where kind = 'scholar_reply_48h'
               and booking_id in (%L, %L, %L, %L, %L, %L) $$,
         :'b_fresh', :'b_49', :'b_73', :'b_quiet', :'b_declined', :'b_lapsed'),
  format($$ values (%L::uuid), (%L::uuid), (%L::uuid) $$, :'b_49', :'b_73', :'b_quiet'),
  'only pending enquiries past 48h and inside their window are marked'
);

select is(
  (select count(*)::int from public.notifications
    where url = '/dashboard/requests/' || :'b_49' and data ->> 'reason' = 'reply_nudge'),
  1,
  'the 48h enquiry produced exactly one reminder'
);

select is(
  (select user_id from public.notifications
    where url = '/dashboard/requests/' || :'b_49' and data ->> 'reason' = 'reply_nudge'),
  :'scholar_id'::uuid,
  'the 48h reminder goes to the scholar'
);

select ok(
  (select body from public.notifications
    where url = '/dashboard/requests/' || :'b_49' and data ->> 'reason' = 'reply_nudge')
    like '%Tarawih%',
  'the reminder names the service asked about'
);

select is(
  (select count(*)::int from public.notifications
    where url in ('/dashboard/requests/' || :'b_fresh', '/dashboard/requests/' || :'b_declined',
                  '/dashboard/requests/' || :'b_lapsed')
      and data ->> 'reason' = 'reply_nudge'),
  0,
  'fresh, declined and lapsed enquiries are not reminded'
);

select is(
  (select count(*)::int from public.email_outbox o
     join public.notifications n on n.id = o.notification_id
    where n.url = '/dashboard/requests/' || :'b_49' and n.data ->> 'reason' = 'reply_nudge'),
  1,
  'the reminder queues one email for a scholar who wants email'
);

select is(
  (select count(*)::int from public.notifications
    where url = '/dashboard/requests/' || :'b_quiet' and data ->> 'reason' = 'reply_nudge'),
  1,
  'a scholar who turned email off is still reminded in-app'
);

select is(
  (select count(*)::int from public.email_outbox o
     join public.notifications n on n.id = o.notification_id
    where n.url = '/dashboard/requests/' || :'b_quiet'),
  0,
  '…but is not emailed — the outbox trigger honours the preference'
);

-- Idempotency: run again, as an overlapping or repeated cron would.
select is(public.nudge_pending_scholars(), 0, 'a second run sends nothing');

select is(
  (select count(*)::int from public.notifications
    where url in ('/dashboard/requests/' || :'b_49', '/dashboard/requests/' || :'b_73',
                  '/dashboard/requests/' || :'b_quiet')
      and data ->> 'reason' = 'reply_nudge'),
  3,
  'still one reminder per due enquiry after the second run'
);

-- ─── 72h · selection ─────────────────────────────────────────────────────────
select set_eq(
  format($$ select booking_id from public.seeker_nudges_due()
             where booking_id in (%L, %L, %L, %L, %L, %L) $$,
         :'b_fresh', :'b_49', :'b_73', :'b_quiet', :'b_declined', :'b_lapsed'),
  format($$ values (%L::uuid) $$, :'b_73'),
  'only the pending enquiry past 72h and inside its window is due for the seeker message'
);

select is(
  (select scholar_name from public.seeker_nudges_due() where booking_id = :'b_73'),
  'Hafiz Bilal Ahmed',
  'the selection carries the scholar''s public name for the message'
);

-- ─── 72h · sending ───────────────────────────────────────────────────────────
select is(
  public.record_seeker_nudge(:'b_49', 'NUDGE-TEST', 'too early', '/x'),
  false,
  'a 49-hour-old enquiry cannot be sent the 72h message'
);

select is(
  public.record_seeker_nudge(:'b_declined', 'NUDGE-TEST', 'answered', '/x'),
  false,
  'an answered enquiry cannot be sent the 72h message'
);

select is(
  public.record_seeker_nudge(:'b_73', 'NUDGE-TEST still waiting', 'body', '/dashboard/requests/' || :'b_73',
                             jsonb_build_object('alternatives', jsonb_build_array('a', 'b', 'c'))),
  true,
  'the due enquiry is sent the 72h message'
);

select is(
  public.record_seeker_nudge(:'b_73', 'NUDGE-TEST still waiting', 'body', '/dashboard/requests/' || :'b_73'),
  false,
  'a second attempt for the same enquiry is refused'
);

select is(
  (select count(*)::int from public.notifications
    where url = '/dashboard/requests/' || :'b_73' and data ->> 'reason' = 'alternatives_nudge'),
  1,
  'exactly one 72h message exists for the enquiry'
);

select is(
  (select user_id from public.notifications
    where url = '/dashboard/requests/' || :'b_73' and data ->> 'reason' = 'alternatives_nudge'),
  :'seeker_id'::uuid,
  'the 72h message goes to the seeker, read from the booking'
);

select is(
  (select count(*)::int from public.booking_nudges
    where booking_id in (:'b_49', :'b_declined') and kind = 'seeker_alternatives_72h'),
  0,
  'refused attempts leave no marker behind'
);

select is(
  (select count(*)::int from public.seeker_nudges_due() where booking_id = :'b_73'),
  0,
  'once sent, the enquiry is no longer due'
);

-- ─── Reach ───────────────────────────────────────────────────────────────────
select ok(
  not has_table_privilege('authenticated', 'public.booking_nudges', 'SELECT')
  and not has_table_privilege('authenticated', 'public.booking_nudges', 'INSERT')
  and not has_table_privilege('anon', 'public.booking_nudges', 'SELECT'),
  'no client role can read or write the markers'
);

select ok(
  not has_function_privilege('authenticated', 'public.nudge_pending_scholars(interval)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.seeker_nudges_due(interval, int)', 'EXECUTE')
  and not has_function_privilege('authenticated',
        'public.record_seeker_nudge(uuid, text, text, text, jsonb, interval)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.nudge_pending_scholars(interval)', 'EXECUTE'),
  'no client role can run the nudges'
);

select * from finish();
rollback;
