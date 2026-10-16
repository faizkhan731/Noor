-- ─────────────────────────────────────────────────────────────────────────────
-- Request moderation, a segment-matching audit filter, and review audit rows
-- with a real before/after — migration 0046.
--
-- A request is broadcast to every matching teacher, and until 0046 it was the
-- one piece of user-written text nobody could report and staff could not take
-- down. What is asserted here is the database's half, which is the half that
-- holds for a direct PostgREST call:
--
--   · `request` is a reportable subject;
--   · a takedown hides the request from the board and from the detail read,
--     refuses new applications, and does not fan out a re-opened request;
--   · only `moderate_request()` can move `removed_at` — not the owner, who has
--     UPDATE on the row;
--   · the decision is audited under `request` with a before/after and a reason,
--     and an admin's takedown is reversed by an admin;
--   · a takedown answering a SAFEGUARDING report is invisible to a moderator in
--     the trail, through every filter, while an admin sees it;
--   · `review.hide` and `review.restore` are distinguishable rows;
--   · the audit filter finds `moderation.report` from "report".
-- ─────────────────────────────────────────────────────────────────────────────
begin;
select plan(49);

-- ═══ Fixtures (as postgres) ══════════════════════════════════════════════════
--   aa046000-…-01  the request          (Fatima's, online, tajweed — Nasreen teaches it)
--   aa046000-…-0a  safeguarding report  aa046000-…-0b  ordinary report
insert into public.requests (id, seeker_id, title, mode, audience, status, budget_period)
values ('aa046000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333301',
        'FEAT- tajweed for my sister, pgTAP probe', 'online', 'myself', 'open', 'month');

insert into public.request_services (request_id, service_id)
select 'aa046000-0000-4000-8000-000000000001', id from public.services where slug = 'tajweed';

-- Bilal has already replied, so there is an applicant to tell.
insert into public.request_applications (id, request_id, scholar_id, pitch)
values ('aa046000-0000-4000-8000-0000000000a1', 'aa046000-0000-4000-8000-000000000001',
        '11111111-1111-4111-8111-111111111101',
        'FEAT- I teach tajweed online most evenings, pgTAP probe.');

-- A review of our own, not "whatever review the database happens to hold": on a
-- freshly reset database there are none, and borrowing one made this file depend on
-- leftover data. Fatima → Bilal, walked through the booking state machine to
-- completed, because only a completed booking can be reviewed.
insert into public.bookings (seeker_id, scholar_id, service_id, message)
select '33333333-3333-4333-8333-333333333301', '11111111-1111-4111-8111-111111111101',
       ss.service_id, 'FEAT- review probe booking'
  from public.scholar_services ss
 where ss.scholar_id = '11111111-1111-4111-8111-111111111101'
 limit 1;
update public.bookings set status = 'accepted'  where message = 'FEAT- review probe booking';
update public.bookings set status = 'confirmed' where message = 'FEAT- review probe booking';
update public.bookings set status = 'completed' where message = 'FEAT- review probe booking';
insert into public.reviews (booking_id, scholar_id, author_id, rating)
select b.id, b.scholar_id, b.seeker_id, 5
  from public.bookings b where b.message = 'FEAT- review probe booking';

create temp table probe_review on commit drop as
  select r.id, r.is_hidden
    from public.reviews r
    join public.bookings b on b.id = r.booking_id
   where b.message = 'FEAT- review probe booking';
grant select on probe_review to authenticated;

-- Scratch for the moderator's view of the trail: `authenticated` cannot create
-- temp tables, so the shape is made here.
create temp table moderator_trail on commit drop as
  select * from public.read_audit_log() with no data;
grant select, insert on moderator_trail to authenticated;

-- ═══ 1. `request` is a reportable subject ════════════════════════════════════
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"11111111-1111-4111-8111-111111111101","user_role":"scholar"}';

select lives_ok(
  $$ insert into public.reports (id, reporter_id, subject_type, subject_id, reason, is_safeguarding)
     values ('aa046000-0000-4000-8000-00000000000b', '11111111-1111-4111-8111-111111111101',
             'request', 'aa046000-0000-4000-8000-000000000001', 'spam', false) $$,
  'a signed-in teacher can report a request'
);

select lives_ok(
  $$ insert into public.reports (id, reporter_id, subject_type, subject_id, reason, is_safeguarding)
     values ('aa046000-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111101',
             'request', 'aa046000-0000-4000-8000-000000000001', 'safeguarding', true) $$,
  'and can route it to the safeguarding partition'
);

-- Positive control for the fan-out assertion in §4: while the request is live,
-- the owner pausing and re-opening it does notify the matching teacher.
set local request.jwt.claims =
  '{"sub":"33333333-3333-4333-8333-333333333301","user_role":"seeker"}';
update public.requests set status = 'paused' where id = 'aa046000-0000-4000-8000-000000000001';
update public.requests set status = 'open'   where id = 'aa046000-0000-4000-8000-000000000001';
reset role;

select cmp_ok(
  (select count(*)::int from public.notifications
    where data ->> 'requestId' = 'aa046000-0000-4000-8000-000000000001'
      and title = 'A new request matches your profile'),
  '>', 0,
  'control: a live request re-opened by its owner is fanned out to a matching teacher'
);

create temp table fanout_before on commit drop as
  select count(*)::int as n from public.notifications
   where data ->> 'requestId' = 'aa046000-0000-4000-8000-000000000001'
     and title = 'A new request matches your profile';

-- ═══ 2. Nobody but moderation moves `removed_at` ═════════════════════════════
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"11111111-1111-4111-8111-111111111101","user_role":"scholar"}';

select throws_ok(
  $$ select public.moderate_request('aa046000-0000-4000-8000-000000000001', true, 'not staff') $$,
  '42501', 'staff only',
  'a teacher cannot take a request down'
);

set local request.jwt.claims =
  '{"sub":"33333333-3333-4333-8333-333333333301","user_role":"seeker"}';

select throws_ok(
  $$ update public.requests set removed_at = now()
      where id = 'aa046000-0000-4000-8000-000000000001' $$,
  '42501', 'removed_at is set by moderation only',
  'the owner cannot set removed_at directly, although they may UPDATE the row'
);

select throws_ok(
  $$ insert into public.requests (seeker_id, title, mode, removed_at)
     values ('33333333-3333-4333-8333-333333333301', 'FEAT- pre-removed', 'online', now()) $$,
  '42501', 'removed_at is set by moderation only',
  'nor insert a request that is already marked removed'
);

select throws_ok(
  $$ select public.moderate_request('aa046000-0000-4000-8000-000000000001', true, 'mine') $$,
  '42501', 'staff only',
  'nor call the moderation function on their own request'
);

-- ═══ 3. A moderator takes it down ════════════════════════════════════════════
set local request.jwt.claims =
  '{"sub":"22222222-2222-4222-8222-222222222203","user_role":"moderator"}';

select throws_ok(
  $$ select public.moderate_request('aa046000-0000-4000-8000-000000000001', true, '  ') $$,
  '22023', 'a reason is required to take a request down',
  'a takedown needs a reason'
);

select throws_ok(
  $$ select public.moderate_request('aa046000-0000-4000-8000-000000000001', true, null,
                                    'aa046000-0000-4000-8000-00000000000a') $$,
  '42501', 'safeguarding reports are admin-only',
  'a moderator cannot act on a safeguarding report, even by id'
);

select throws_ok(
  $$ select public.moderate_request('aa046000-0000-4000-8000-000000000002', true, 'wrong one',
                                    'aa046000-0000-4000-8000-00000000000b') $$,
  '22023', 'that report is not about this request',
  'a report about one request cannot be used to take down another'
);

select isnt(
  public.moderate_request('aa046000-0000-4000-8000-000000000001', true,
                          'FEAT- advertising, pgTAP', 'aa046000-0000-4000-8000-00000000000b'),
  null,
  'a moderator takes a request down from an ordinary report'
);

-- Re-asserting the same state is a no-op: no second row, no second notification.
do $$ begin
  perform public.moderate_request('aa046000-0000-4000-8000-000000000001', true, 'FEAT- again');
end $$;

reset role;

select isnt(
  (select removed_at from public.requests where id = 'aa046000-0000-4000-8000-000000000001'),
  null,
  'removed_at is set'
);

select is(
  (select status::text from public.requests where id = 'aa046000-0000-4000-8000-000000000001'),
  'open',
  'status is untouched — the takedown is orthogonal, so a restore is lossless'
);

-- ═══ 4. Off the board, and closed to new replies ═════════════════════════════
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"11111111-1111-4111-8111-111111111102","user_role":"scholar"}';

select is(
  (select count(*)::int from public.browse_requests(p_limit => 200)
    where id = 'aa046000-0000-4000-8000-000000000001'),
  0,
  'a removed request is not on the board'
);

select is(
  (select (public.request_detail('aa046000-0000-4000-8000-000000000001')).id),
  null,
  'and request_detail() returns nothing for it'
);

select throws_ok(
  $$ insert into public.request_applications (request_id, scholar_id, pitch)
     values ('aa046000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111102',
             'FEAT- I would love to help with tajweed, pgTAP probe.') $$,
  '23514', 'that request is no longer open',
  'a new application is refused, in the same words as for a closed request'
);

-- The existing applicant keeps their reply, and is told it is no longer available.
set local request.jwt.claims =
  '{"sub":"11111111-1111-4111-8111-111111111101","user_role":"scholar"}';

select is(
  (select removed from public.my_application_requests()
    where request_id = 'aa046000-0000-4000-8000-000000000001'),
  true,
  'the applicant''s own list says the request was removed'
);

reset role;

select is(
  (select status::text from public.request_applications
    where id = 'aa046000-0000-4000-8000-0000000000a1'),
  'sent',
  'the existing application is left exactly as it was'
);

select is(
  (select count(*)::int from public.notifications
    where user_id = '11111111-1111-4111-8111-111111111101'
      and data ->> 'requestId' = 'aa046000-0000-4000-8000-000000000001'
      and title = 'A request you replied to is no longer available'),
  1,
  'the waiting applicant is told once — the repeat call wrote nothing'
);

select is(
  (select count(*)::int from public.notifications
    where user_id = '33333333-3333-4333-8333-333333333301'
      and data ->> 'requestId' = 'aa046000-0000-4000-8000-000000000001'
      and title = 'Your request was taken off the board'),
  1,
  'the owner is told once'
);

select ok(
  (select bool_and(body not like '%FEAT- advertising%') from public.notifications
    where data ->> 'requestId' = 'aa046000-0000-4000-8000-000000000001'),
  'no notification carries the moderator''s reason'
);

-- Re-opening a removed request notifies nobody. Owner pauses and re-opens it.
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"33333333-3333-4333-8333-333333333301","user_role":"seeker"}';
update public.requests set status = 'paused' where id = 'aa046000-0000-4000-8000-000000000001';
update public.requests set status = 'open'   where id = 'aa046000-0000-4000-8000-000000000001';
reset role;

select is(
  (select count(*)::int from public.notifications
    where data ->> 'requestId' = 'aa046000-0000-4000-8000-000000000001'
      and title = 'A new request matches your profile'),
  (select n from fanout_before),
  'a removed request re-opened by its owner is not fanned out'
);

-- ═══ 5. The audit row ═════════════════════════════════════════════════════════
select is(
  (select count(*)::int from public.audit_log
    where subject_type = 'request' and subject_id = 'aa046000-0000-4000-8000-000000000001'
      and action = 'request.remove'),
  1,
  'one request.remove row, filed under the request'
);

select is(
  (select before || after from public.audit_log
    where subject_type = 'request' and subject_id = 'aa046000-0000-4000-8000-000000000001'
      and action = 'request.remove'),
  '{"removed": true, "status": "open", "reason": "FEAT- advertising, pgTAP",
    "report_id": "aa046000-0000-4000-8000-00000000000b"}'::jsonb,
  'it records removed false → true (the merge keeps after''s value), the reason and the report'
);

select is(
  (select (before ->> 'removed') from public.audit_log
    where subject_type = 'request' and subject_id = 'aa046000-0000-4000-8000-000000000001'
      and action = 'request.remove'),
  'false',
  'and the before side says it was not removed'
);

select is(
  (select actor_id::text from public.audit_log
    where subject_type = 'request' and subject_id = 'aa046000-0000-4000-8000-000000000001'
      and action = 'request.remove'),
  '22222222-2222-4222-8222-222222222203',
  'the actor is the moderator who decided'
);

-- ═══ 6. Restore, and the admin/moderator ladder ══════════════════════════════
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-4222-8222-222222222203","user_role":"moderator"}';

select is(
  public.moderate_request('aa046000-0000-4000-8000-000000000001', false),
  null,
  'a moderator restores their own takedown, without needing a reason'
);

set local request.jwt.claims =
  '{"sub":"11111111-1111-4111-8111-111111111102","user_role":"scholar"}';

select is(
  (select count(*)::int from public.browse_requests(p_limit => 200)
    where id = 'aa046000-0000-4000-8000-000000000001'),
  1,
  'restored, it is back on the board'
);

reset role;

select is(
  (select jsonb_build_object('before', before ->> 'removed', 'after', after ->> 'removed')
     from public.audit_log
    where subject_type = 'request' and subject_id = 'aa046000-0000-4000-8000-000000000001'
      and action = 'request.restore'),
  '{"before": "true", "after": "false"}'::jsonb,
  'the restore row says true → false'
);

-- An admin takes it down over the SAFEGUARDING report.
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-4222-8222-222222222201","user_role":"admin"}';

select isnt(
  public.moderate_request('aa046000-0000-4000-8000-000000000001', true, null,
                          'aa046000-0000-4000-8000-00000000000a'),
  null,
  'an admin takes it down from a safeguarding report, the report''s category as the reason'
);

set local request.jwt.claims =
  '{"sub":"22222222-2222-4222-8222-222222222203","user_role":"moderator"}';

select throws_ok(
  $$ select public.moderate_request('aa046000-0000-4000-8000-000000000001', false) $$,
  '42501', 'an admin took this request down, so only an admin can restore it',
  'a moderator cannot reverse an admin''s takedown'
);

-- ═══ 7. The partition: a moderator never meets the safeguarding takedown ═════
insert into moderator_trail
  select * from public.read_audit_log(p_since => now(), p_limit => 200);
insert into moderator_trail
  select * from public.read_audit_log(p_action => 'request', p_since => now(), p_limit => 200);
insert into moderator_trail
  select * from public.read_audit_log(p_subject_type => 'request',
                                      p_subject_id => 'aa046000-0000-4000-8000-000000000001',
                                      p_limit => 200);
insert into moderator_trail
  select * from public.read_audit_log(p_action => 'remove', p_since => now(), p_limit => 200);

select is(
  (select count(*)::int from moderator_trail
    where after ->> 'report_id' = 'aa046000-0000-4000-8000-00000000000a'),
  0,
  'a moderator sees the safeguarding takedown through no filter: all, action, subject, segment'
);

select is(
  (select count(distinct action)::int from moderator_trail
    where subject_id = 'aa046000-0000-4000-8000-000000000001'),
  2,
  'while the moderator''s own remove and restore rows still reach them'
);

set local request.jwt.claims =
  '{"sub":"22222222-2222-4222-8222-222222222201","user_role":"admin"}';

select is(
  (select count(*)::int from public.read_audit_log(p_subject_type => 'request',
     p_subject_id => 'aa046000-0000-4000-8000-000000000001', p_limit => 200)
    where after ->> 'report_id' = 'aa046000-0000-4000-8000-00000000000a'
      and after ->> 'reason' = 'Report: safeguarding'),
  1,
  'an admin sees it, with the report and the reason'
);

select is(
  public.moderate_request('aa046000-0000-4000-8000-000000000001', false),
  null,
  'and an admin can restore it'
);

-- ═══ 8. Reviews: hide and restore are different rows ═════════════════════════
set local request.jwt.claims =
  '{"sub":"33333333-3333-4333-8333-333333333301","user_role":"seeker"}';

select throws_ok(
  $$ select * from public.moderate_review((select id from probe_review), true, 'nope') $$,
  '42501', 'staff only',
  'a non-staff caller cannot hide a review'
);

set local request.jwt.claims =
  '{"sub":"22222222-2222-4222-8222-222222222203","user_role":"moderator"}';

select is(
  (select count(*)::int from public.moderate_review((select id from probe_review), true,
                                                    'FEAT- off-topic, pgTAP')),
  1,
  'a moderator hides a review and gets its scholar back for the cache'
);
do $$ begin
  perform public.moderate_review((select id from probe_review), true, 'FEAT- twice');
  perform public.moderate_review((select id from probe_review), false);
end $$;

reset role;

select is(
  (select array_agg(action order by id) from public.audit_log
    where subject_type = 'review' and subject_id = (select id::text from probe_review)
      and created_at >= now()),
  array['review.hide', 'review.restore'],
  'one review.hide and one review.restore row — the repeated hide wrote nothing'
);

select is(
  (select jsonb_build_object('before', before, 'after', after) from public.audit_log
    where subject_type = 'review' and subject_id = (select id::text from probe_review)
      and action = 'review.hide' and created_at >= now()),
  '{"before": {"is_hidden": false},
    "after": {"is_hidden": true, "reason": "FEAT- off-topic, pgTAP"}}'::jsonb,
  'the hide row says is_hidden false → true, with the reason'
);

select is(
  (select jsonb_build_object('before', before, 'after', after) from public.audit_log
    where subject_type = 'review' and subject_id = (select id::text from probe_review)
      and action = 'review.restore' and created_at >= now()),
  '{"before": {"is_hidden": true}, "after": {"is_hidden": false, "reason": null}}'::jsonb,
  'the restore row says is_hidden true → false'
);

select is(
  (select is_hidden from public.reviews where id = (select id from probe_review)),
  false,
  'and the review is visible again'
);

-- ═══ 9. The action filter matches any segment ════════════════════════════════
insert into public.audit_log (actor_id, action, subject_type, subject_id)
values ('11111111-1111-4111-8111-111111111101', 'moderation.report', 'report',
        'aa046000-0000-4000-8000-00000000000b'),
       ('11111111-1111-4111-8111-111111111101', 'moderation.report', 'report',
        'aa046000-0000-4000-8000-00000000000a'),
       ('22222222-2222-4222-8222-222222222203', 'moderation.hideReview', 'review',
        (select id::text from probe_review));

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-4222-8222-222222222201","user_role":"admin"}';

select is(
  (select count(*)::int from public.read_audit_log(p_action => 'report', p_since => now())
    where action = 'moderation.report'),
  2,
  '"report" finds moderation.report — it matched nothing before 0046'
);

select is(
  (select count(*)::int from public.read_audit_log(p_action => 'HideReview', p_since => now())
    where action = 'moderation.hideReview'),
  1,
  'matching is case-insensitive on both sides, so a camelCase action is found by name'
);

select is(
  (select count(*)::int from public.read_audit_log(p_action => 'eport', p_since => now())),
  0,
  'it matches the start of a segment, not any substring'
);

select is(
  (select count(*)::int from public.read_audit_log(p_action => '%', p_since => now())),
  0,
  'a wildcard character is matched literally'
);

set local request.jwt.claims =
  '{"sub":"22222222-2222-4222-8222-222222222203","user_role":"moderator"}';

select is(
  (select count(*)::int from public.read_audit_log(p_action => 'report', p_since => now())
    where subject_id = 'aa046000-0000-4000-8000-00000000000a'
       or after ->> 'report_id' = 'aa046000-0000-4000-8000-00000000000a'),
  0,
  'the wider match still shows a moderator nothing about the safeguarding report'
);

reset role;

-- ═══ 10. Grants ═══════════════════════════════════════════════════════════════
select ok(
  not has_function_privilege('anon', 'public.moderate_request(uuid, boolean, text, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.moderate_review(uuid, boolean, text, uuid)', 'execute'),
  'anon cannot execute either moderation function'
);

select ok(
  has_function_privilege('authenticated', 'public.moderate_request(uuid, boolean, text, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.moderate_review(uuid, boolean, text, uuid)', 'execute'),
  'authenticated can — the staff check is inside'
);

select ok(
  (select bool_and(coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=%')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('moderate_request', 'moderate_review', 'protect_request_moderation',
                        'my_application_requests')),
  'every new function pins search_path'
);

select * from finish();
rollback;
