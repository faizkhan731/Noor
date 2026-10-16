-- ─────────────────────────────────────────────────────────────────────────────
-- The safeguarding partition holds for EVERY audit row, and a teacher's trail is
-- whole — migration 0043.
--
-- 0037 hid a moderator from the row `resolve_report()` files under a safeguarding
-- report. It did not hide the rows `createAction({ audit: true })` wrote beside
-- it, which named an actor and an action and no subject: `moderation.report` told
-- every moderator who had just raised a report (the reporter of a child-safety
-- report included), and `moderation.resolve` told them which admin closed it and
-- when. No join can partition a row that names nothing.
--
-- So this file plants every shape of row a safeguarding report or message can
-- leave in the trail — the definer function's own row, the new named rows from the
-- action layer, the legacy subject-less rows already in production tables, and a
-- row whose subject no longer resolves — and asserts that a moderator gets ZERO of
-- them through every filter the reader offers, while an admin gets all of them and
-- the ordinary, non-safeguarding rows still reach the moderator.
-- ─────────────────────────────────────────────────────────────────────────────
begin;
select plan(24);

-- Fixed ids, so assertions can name exactly what they mean.
--   a5d18000-…-0a  safeguarding report      a5d18000-…-0b  ordinary report
--   a5d18000-…-0c  safeguarding message     a5d18000-…-0d  ordinary message
--   a5d18000-…-0e  a report id that no longer resolves (fail-closed probe)
insert into public.reports (id, reporter_id, subject_type, subject_id, reason, is_safeguarding)
values ('a5d18000-0000-4000-8000-00000000000a', '33333333-3333-4333-8333-333333333301',
        'scholar', '11111111-1111-4111-8111-111111111101', 'safeguarding', true),
       ('a5d18000-0000-4000-8000-00000000000b', '33333333-3333-4333-8333-333333333301',
        'scholar', '11111111-1111-4111-8111-111111111101', 'spam', false);

insert into public.contact_messages (id, topic, name, email, message)
values ('a5d18000-0000-4000-8000-00000000000c', 'safeguarding', 'FIX- probe', 'probe@example.test',
        'FIX- a safeguarding concern, pgTAP probe'),
       ('a5d18000-0000-4000-8000-00000000000d', 'support', 'FIX- probe', 'probe@example.test',
        'FIX- an ordinary support question, pgTAP probe');

-- Rows exactly as each writer produces them.
insert into public.audit_log (actor_id, action, subject_type, subject_id, ip, user_agent)
values
  -- createAction, new style: named subjects.
  ('33333333-3333-4333-8333-333333333301', 'moderation.report', 'report',
   'a5d18000-0000-4000-8000-00000000000a', '203.0.113.9', 'pgtap'),
  ('33333333-3333-4333-8333-333333333301', 'moderation.report', 'report',
   'a5d18000-0000-4000-8000-00000000000b', '203.0.113.9', 'pgtap'),
  ('22222222-2222-4222-8222-222222222201', 'contact.resolve', 'contact_message',
   'a5d18000-0000-4000-8000-00000000000c', '203.0.113.9', 'pgtap'),
  ('22222222-2222-4222-8222-222222222201', 'contact.resolve', 'contact_message',
   'a5d18000-0000-4000-8000-00000000000d', '203.0.113.9', 'pgtap'),
  -- createAction, old style: subject-less rows already in the table.
  ('33333333-3333-4333-8333-333333333301', 'moderation.report', null, null, '203.0.113.9', 'pgtap'),
  ('22222222-2222-4222-8222-222222222201', 'moderation.resolve', null, null, '203.0.113.9', 'pgtap'),
  ('22222222-2222-4222-8222-222222222201', 'contact.resolve', null, null, '203.0.113.9', 'pgtap'),
  ('33333333-3333-4333-8333-333333333301', 'contact.submit', null, null, '203.0.113.9', 'pgtap'),
  -- A report row whose subject does not resolve. 0037's `not exists (… safeguarding)`
  -- showed this to a moderator; a deleted safeguarding report would have been one.
  ('22222222-2222-4222-8222-222222222201', 'report.actioned', 'report',
   'a5d18000-0000-4000-8000-00000000000e', '203.0.113.9', 'pgtap');

-- The ids a moderator must never meet in the trail, under any action.
create temp table hidden_subject(id text) on commit drop;
insert into hidden_subject values
  ('a5d18000-0000-4000-8000-00000000000a'),
  ('a5d18000-0000-4000-8000-00000000000c'),
  ('a5d18000-0000-4000-8000-00000000000e');

grant select on hidden_subject to authenticated;

-- Scratch space for section 4, created here because `authenticated` cannot create
-- temp tables.
create temp table bilal_trail as
  select * from public.read_audit_log() with no data;
grant select, insert on bilal_trail to authenticated;

set local role authenticated;

-- The definer function's own row, written the real way: an admin resolves the
-- safeguarding report through `resolve_report()`.
set local request.jwt.claims =
  '{"sub":"22222222-2222-4222-8222-222222222201","user_role":"admin"}';
select lives_ok(
  $$ select public.resolve_report('a5d18000-0000-4000-8000-00000000000a', 'actioned', 'FIX- escalated') $$,
  'an admin resolves the safeguarding report, and resolve_report() files its audit row'
);

-- ═══ 1. The moderator, through every filter the reader offers ════════════════
set local request.jwt.claims =
  '{"sub":"22222222-2222-4222-8222-222222222203","user_role":"moderator"}';

select is(
  (select count(*)::int from public.read_audit_log(p_since => now(), p_limit => 200) t
    where t.subject_id in (select id from hidden_subject)),
  0,
  'unfiltered: zero rows whose subject is a safeguarding report or message, via any action'
);

select is(
  (select count(*)::int from public.read_audit_log(p_since => now(), p_limit => 200) t
    where t.subject_type is null and t.action = any (array['moderation.report','moderation.resolve','contact.submit','contact.resolve'])),
  0,
  'unfiltered: zero subject-less moderation.report / moderation.resolve / contact.* rows — '
  'they cannot be partitioned by subject, so they are admin-only'
);

select is(
  (select count(*)::int from public.read_audit_log(p_actor_id => '33333333-3333-4333-8333-333333333301', p_since => now(), p_limit => 200) t
    where t.action like 'moderation.%' or t.action like 'contact.%'),
  1,
  'filtered by the reporter: only the ordinary report''s row — not the safeguarding '
  'one, and not the subject-less one that would name the reporter of either'
);

select is(
  (select count(*)::int from public.read_audit_log(p_action => 'report', p_since => now(), p_limit => 200) t
    where t.subject_id in (select id from hidden_subject)),
  0,
  'action prefix "report": the resolve_report() row is hidden'
);

select is(
  (select count(*)::int from public.read_audit_log(p_action => 'moderation', p_since => now(), p_limit => 200) t
    where t.subject_id in (select id from hidden_subject) or t.subject_type is null),
  0,
  'action prefix "moderation": no safeguarding row and no subject-less row'
);

select is(
  (select count(*)::int from public.read_audit_log(p_action => 'contact', p_since => now(), p_limit => 200) t
    where t.subject_id in (select id from hidden_subject) or t.subject_type is null),
  0,
  'action prefix "contact": the safeguarding message''s resolution is hidden'
);

select is(
  (select count(*)::int from public.read_audit_log(
      p_subject_type => 'report', p_subject_id => 'a5d18000-0000-4000-8000-00000000000a')),
  0,
  'asked for by id: the safeguarding report still yields nothing'
);

select is(
  (select count(*)::int from public.read_audit_log(
      p_subject_type => 'contact_message', p_subject_id => 'a5d18000-0000-4000-8000-00000000000c')),
  0,
  'asked for by id: the safeguarding message still yields nothing'
);

select is(
  (select count(*)::int from public.read_audit_log(
      p_subject_type => 'report', p_subject_id => 'a5d18000-0000-4000-8000-00000000000e')),
  0,
  'a report row whose subject does not resolve is hidden — the partition fails closed'
);

select is(
  (select count(*)::int from public.read_audit_log(
      p_actor_id => '22222222-2222-4222-8222-222222222201', p_since => now(), p_limit => 200) t
    where t.subject_id in (select id from hidden_subject)
       or (t.subject_type is null and t.action = any (array['moderation.report','moderation.resolve','contact.submit','contact.resolve']))),
  0,
  'filtered by the resolving admin: nothing that says they handled a safeguarding item'
);

-- And the partition is a partition, not a blanket.
select is(
  (select count(*)::int from public.read_audit_log(
      p_subject_type => 'report', p_subject_id => 'a5d18000-0000-4000-8000-00000000000b')),
  1,
  'the ordinary report''s row still reaches the moderator'
);

select is(
  (select count(*)::int from public.read_audit_log(
      p_subject_type => 'contact_message', p_subject_id => 'a5d18000-0000-4000-8000-00000000000d')),
  1,
  'and so does the ordinary message''s'
);

-- ═══ 2. The admin sees all of it ═════════════════════════════════════════════
set local request.jwt.claims =
  '{"sub":"22222222-2222-4222-8222-222222222201","user_role":"admin"}';

select is(
  (select count(*)::int from public.read_audit_log(
      p_subject_type => 'report', p_subject_id => 'a5d18000-0000-4000-8000-00000000000a')),
  2,
  'an admin sees the safeguarding report''s rows: the report itself and the resolution'
);

select is(
  (select count(*)::int from public.read_audit_log(p_since => now(), p_limit => 200) t
    where t.subject_type is null and t.action = any (array['moderation.report','moderation.resolve','contact.submit','contact.resolve'])
),
  4,
  'and the four legacy subject-less rows'
);

-- ═══ 3. Shape ════════════════════════════════════════════════════════════════
reset role;

select ok(
  public.audit_admin_only_actions()
    @> array['moderation.report', 'moderation.resolve', 'contact.submit', 'contact.resolve']::text[],
  'the admin-only list names the four actions that wrote subject-less rows about partitioned data'
);

select ok(
  not has_function_privilege('authenticated', 'public.audit_admin_only_actions()', 'execute')
  and not has_function_privilege('anon', 'public.audit_admin_only_actions()', 'execute'),
  'the list is granted to no client role'
);

select ok(
  (select p.prosrc from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'read_audit_log')
  !~* '(insert|update|delete|truncate)\s',
  'read_audit_log() still contains no write statement'
);

-- ═══ 4. A teacher's whole trail ══════════════════════════════════════════════
-- Bilal (…101). One row in each place a teacher's history is filed, plus a row
-- about somebody else that must not appear.
insert into public.verification_requests (id, scholar_id, status)
values ('a5d18000-0000-4000-8000-0000000000f1', '11111111-1111-4111-8111-111111111101', 'withdrawn');

insert into public.audit_log (actor_id, action, subject_type, subject_id, after)
values
  ('22222222-2222-4222-8222-222222222201', 'verification.approve', 'verification_request',
   'a5d18000-0000-4000-8000-0000000000f2',
   '{"scholar_id":"11111111-1111-4111-8111-111111111101","status":"approved"}'),
  ('11111111-1111-4111-8111-111111111101', 'verification.submit', 'verification_request',
   'a5d18000-0000-4000-8000-0000000000f1', null),
  ('22222222-2222-4222-8222-222222222201', 'user.suspend', 'profile',
   '11111111-1111-4111-8111-111111111101', '{"reason":"FIX- probe"}'),
  (null, 'verification.expired', 'scholar', '11111111-1111-4111-8111-111111111101',
   '{"verification_level":"email_verified"}'),
  ('11111111-1111-4111-8111-111111111101', 'onboarding.setListed', null, null, null),
  -- Somebody else's suspension: must stay out of Bilal's trail.
  ('22222222-2222-4222-8222-222222222201', 'user.suspend', 'profile',
   '11111111-1111-4111-8111-111111111102', '{"reason":"FIX- other"}');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-4222-8222-222222222203","user_role":"moderator"}';

insert into bilal_trail
select * from public.read_audit_log(
  p_subject_type => 'scholar',
  p_subject_id   => '11111111-1111-4111-8111-111111111101',
  p_since        => now(),
  p_limit        => 200);

select ok(
  exists (select 1 from bilal_trail where action = 'verification.approve'),
  'History includes the approval, filed under verification_request with the scholar in `after`'
);

select ok(
  exists (select 1 from bilal_trail where action = 'verification.submit'),
  'and the submission, filed under a request that names only its own id'
);

select ok(
  exists (select 1 from bilal_trail where action = 'user.suspend'),
  'and the suspension, filed under the teacher''s profile'
);

select ok(
  exists (select 1 from bilal_trail where action = 'verification.expired'),
  'and document expiry, filed under scholar'
);

select ok(
  exists (select 1 from bilal_trail where action = 'onboarding.setListed'),
  'and the listing change, a subject-less row whose actor is the teacher'
);

select is(
  (select count(*)::int from bilal_trail
    where subject_id = '11111111-1111-4111-8111-111111111102'),
  0,
  'and nothing about any other teacher'
);

reset role;
select * from finish();
rollback;
