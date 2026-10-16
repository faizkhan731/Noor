-- ─────────────────────────────────────────────────────────────────────────────
-- The requests board — migration 0032
--
-- A request is a family saying, in public, what they need for their children.
-- That makes this table the most sensitive *new* surface in the product, and the
-- assertions below are mostly about what it CANNOT do:
--
--   · a scholar cannot read the `requests` table, only the anonymised card;
--   · the card's composite type has nowhere to put a phone number;
--   · `anon` cannot reach the board at all, so it is not scrapeable;
--   · an unverified scholar cannot apply to teach children (PRD TS-2);
--   · a seeker cannot rewrite a scholar's pitch, and vice versa.
--
-- Structural assertions are preferred over behavioural ones wherever both are
-- possible: a shape that cannot express a phone number stays safe under every
-- future edit to the body, whereas "it did not return one this time" does not.
-- ─────────────────────────────────────────────────────────────────────────────
begin;
create extension if not exists pgtap with schema extensions;

select plan(19);

-- ═══ 1. The anonymised card cannot carry contact details ═════════════════════
select ok(
  (select string_agg(a.attname, ',' order by a.attnum)
     from pg_type t
     join pg_class c on c.oid = t.typrelid
     join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
     join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'request_card')
  !~* '(phone|email|address|seeker_id|full_name|date_of_birth)',
  'request_card has no column that could hold contact details or identify the seeker'
);

select is(
  (select pg_get_function_result(p.oid)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'browse_requests'),
  'SETOF request_card',
  'browse_requests returns the safe composite and nothing else'
);

-- ═══ 2. The board is not public ══════════════════════════════════════════════
-- An unauthenticated request board would be a scrapeable directory of families
-- looking for teachers for their children. This is the assertion that stops it.
select ok(
  not has_function_privilege('anon', 'public.browse_requests(text, text, text, text[], public.teaching_mode, public.time_of_day[], public.request_audience, integer, integer)', 'execute'),
  'anon cannot browse the request board'
);

select ok(
  has_function_privilege('authenticated', 'public.browse_requests(text, text, text, text[], public.teaching_mode, public.time_of_day[], public.request_audience, integer, integer)', 'execute'),
  'a signed-in scholar can'
);

select ok(
  not has_function_privilege('anon', 'public.request_detail(uuid)', 'execute'),
  'anon cannot open a single request either'
);

-- ═══ 3. No policy exposes the tables themselves ══════════════════════════════
select is_empty(
  $$ select tablename || '.' || policyname
       from pg_policies
      where schemaname = 'public'
        and tablename in ('requests', 'request_services', 'request_applications')
        and 'anon' = any (roles) $$,
  'no policy on the request rail mentions anon'
);

select ok(
  not has_table_privilege('anon', 'public.requests', 'SELECT'),
  'anon holds no grant on requests'
);

-- ═══ 4. Fixtures ═════════════════════════════════════════════════════════════
-- Fatima (seeker) posts two requests: one for herself, one for her children.
-- Bilal is document_verified; Rashid is not. That difference is the whole of the
-- safeguarding test below.
insert into public.requests (id, seeker_id, title, audience, mode, city_id, notes, status)
values (
  '77777777-7777-4777-8777-777777777701',
  '33333333-3333-4333-8333-333333333301',
  'Need a Qur''an teacher for evenings',
  'myself', 'online', null,
  'Call me on 98200 11223 or email me at fatima@example.test',
  'paused'
), (
  '77777777-7777-4777-8777-777777777702',
  '33333333-3333-4333-8333-333333333301',
  'Hifz teacher for two children',
  'children', 'online', null, null,
  'paused'
);

insert into public.request_services (request_id, service_id)
select '77777777-7777-4777-8777-777777777701', id
  from public.services where slug = 'quran-teaching';

-- ═══ 5. Notes are redacted, unconditionally ══════════════════════════════════
-- A request is broadcast to every scholar on the platform. There is no
-- counterparty to unlock with, so unlike a booking conversation this never
-- becomes visible.
select is(
  (select notes from public.requests where id = '77777777-7777-4777-8777-777777777701'),
  'Call me on [contact hidden] or email me at [contact hidden]',
  'a phone number and an email in the notes are both stripped before storage'
);

select is(
  (select notes_redacted from public.requests where id = '77777777-7777-4777-8777-777777777701'),
  true,
  'and the fact that we redacted is recorded, so the UI can explain the gap'
);

-- ═══ 6. Opening a request notifies matching scholars, capped ═════════════════
update public.requests set status = 'open'
 where id = '77777777-7777-4777-8777-777777777701';

select ok(
  (select count(*) from public.notifications
    where data ->> 'requestId' = '77777777-7777-4777-8777-777777777701') > 0,
  'opening a request notifies at least one scholar who offers that service'
);

select ok(
  (select count(*) from public.notifications
    where data ->> 'requestId' = '77777777-7777-4777-8777-777777777701') <= 40,
  'the fan-out is capped at 40 recipients — an uncapped notify is a write storm'
);

-- ═══ 7. Safeguarding: children's requests need Sanad verification ════════════
update public.requests set status = 'open'
 where id = '77777777-7777-4777-8777-777777777702';

-- Rashid is the unverified fixture.
update public.scholars set verification_level = 'unverified'
 where id = '11111111-1111-4111-8111-111111111108';

select throws_ok(
  $$ insert into public.request_applications (request_id, scholar_id, pitch)
     values ('77777777-7777-4777-8777-777777777702',
             '11111111-1111-4111-8111-111111111108',
             'Assalamu alaikum, I would be glad to teach your children.') $$,
  '42501',
  null,
  'an unverified scholar cannot apply to teach children (PRD TS-2)'
);

update public.scholars set verification_level = 'document_verified'
 where id = '11111111-1111-4111-8111-111111111108';

-- ═══ 8. Applying wires up the conversation, the counter and the notice ═══════
insert into public.request_applications (id, request_id, scholar_id, pitch)
values (
  '88888888-8888-4888-8888-888888888801',
  '77777777-7777-4777-8777-777777777701',
  '11111111-1111-4111-8111-111111111101',
  'Assalamu alaikum, I teach Qur''an in the evenings and would be glad to help.'
);

select is(
  (select application_count from public.requests
    where id = '77777777-7777-4777-8777-777777777701'),
  1,
  'the application counter is maintained by the trigger, not by the caller'
);

select is(
  (select count(*)::int from public.conversation_participants cp
     join public.conversations c on c.id = cp.conversation_id
    where c.application_id = '88888888-8888-4888-8888-888888888801'),
  2,
  'a conversation with both parties is created with the application'
);

-- ═══ 9. A conversation belongs to exactly one subject ════════════════════════
select throws_ok(
  $$ insert into public.conversations (booking_id, application_id) values (null, null) $$,
  '23514',
  null,
  'a conversation with neither a booking nor an application is rejected'
);

-- ═══ 10. Messages on an application conversation stay redacted ═══════════════
-- Only an accepted booking releases contact details (PRD TS-1). There is no
-- path from an application to an unlocked conversation, and this asserts it.
insert into public.messages (conversation_id, sender_id, body)
select c.id, '11111111-1111-4111-8111-111111111101',
       'You can reach me on +91 98200 44556'
  from public.conversations c
 where c.application_id = '88888888-8888-4888-8888-888888888801';

select is(
  (select m.body from public.messages m
     join public.conversations c on c.id = m.conversation_id
    where c.application_id = '88888888-8888-4888-8888-888888888801'),
  'You can reach me on [contact hidden]',
  'a phone number in an application conversation is stripped — there is no unlock path'
);

-- ═══ 11. Neither party may rewrite the other's half ══════════════════════════
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"33333333-3333-4333-8333-333333333301","user_role":"seeker"}';

select throws_ok(
  $$ update public.request_applications
        set pitch = 'Something the scholar never wrote, at least twenty chars'
      where id = '88888888-8888-4888-8888-888888888801' $$,
  '42501',
  null,
  'the seeker cannot rewrite the scholar''s pitch'
);

set local request.jwt.claims =
  '{"sub":"11111111-1111-4111-8111-111111111101","user_role":"scholar"}';

select throws_ok(
  $$ update public.request_applications
        set status = 'shortlisted'
      where id = '88888888-8888-4888-8888-888888888801' $$,
  '42501',
  null,
  'a scholar cannot shortlist themselves'
);

-- ═══ 12. A scholar cannot read the requests table directly ═══════════════════
-- The board is reachable only through browse_requests(). If a policy is ever
-- widened to "any authenticated user may read open requests", this fails — and
-- that is the review conversation worth forcing, because such a policy would
-- also expose `seeker_id`.
select is_empty(
  $$ select id::text from public.requests
      where seeker_id <> '11111111-1111-4111-8111-111111111101' $$,
  'a scholar selecting from requests directly sees nothing at all'
);

select * from finish();
rollback;
