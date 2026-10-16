-- ═════════════════════════════════════════════════════════════════════════════
-- Trust rail: contact gating and verification decisions
--
-- The two promises the product's trust claims rest on, both enforced in SQL
-- rather than in the actions that call them:
--
--   TS-1  contact details do not exist for either party until acceptance
--   UF-4  a verification decision is atomic, audited, and never self-served
--
-- Ids are captured with \gset rather than a temp table: the tests switch to the
-- `authenticated` role to exercise auth.uid(), and a temp table created as
-- postgres is not readable from there.
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

select
  (select id from public.scholars order by slug limit 1) as scholar_id,
  (select id from public.profiles
    where id <> (select id from public.scholars order by slug limit 1)
    order by id limit 1) as seeker_id,
  (select id from public.services where slug = 'nikah') as service_id
\gset

insert into public.bookings (seeker_id, scholar_id, service_id, message)
values (:'seeker_id', :'scholar_id', :'service_id', 'Trust rail test');

select id as booking_id from public.bookings where message = 'Trust rail test' limit 1
\gset

-- ─── TS-1 · contact gating ───────────────────────────────────────────────────
select is(
  (select contact_unlocked_at from public.bookings where id = :'booking_id'),
  null,
  'a new booking has no contact unlock timestamp'
);

-- Impersonate the seeker so auth.uid() resolves inside the SECURITY DEFINER fn.
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', :'seeker_id', 'role', 'authenticated')::text, true);

select is_empty(
  $$ select * from public.booking_contact('$$ || :'booking_id' || $$') $$,
  'before acceptance, booking_contact returns nothing to the seeker (TS-1)'
);

reset role;

-- Accept, which the transition trigger turns into a contact unlock.
update public.bookings set status = 'accepted' where id = :'booking_id';

select isnt(
  (select contact_unlocked_at from public.bookings where id = :'booking_id'),
  null,
  'accepting stamps contact_unlocked_at'
);

set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', :'seeker_id', 'role', 'authenticated')::text, true);

select isnt_empty(
  $$ select * from public.booking_contact('$$ || :'booking_id' || $$') $$,
  'after acceptance the seeker can see the scholar''s details'
);

select is(
  (select party from public.booking_contact(:'booking_id')),
  'scholar',
  'the seeker is shown the SCHOLAR''s details, not their own'
);

select isnt(
  (select email from public.booking_contact(:'booking_id')),
  null,
  'the unlocked record carries a real email, which lives in auth.users'
);

-- ─── A stranger is refused outright ──────────────────────────────────────────
select set_config('request.jwt.claims',
  json_build_object('sub', '00000000-0000-0000-0000-0000000000fe', 'role', 'authenticated')::text,
  true);

select throws_ok(
  $$ select * from public.booking_contact('$$ || :'booking_id' || $$') $$,
  '42501', null,
  'someone who is not a party to the booking is refused'
);

reset role;

select is_empty(
  $$ select 1 where has_function_privilege('anon', 'public.booking_contact(uuid)', 'EXECUTE') $$,
  'anon cannot execute booking_contact at all'
);

-- ─── UF-4 · verification decisions ───────────────────────────────────────────
insert into public.verification_requests (scholar_id, requested_level)
values (:'scholar_id', 'document_verified');

select id as request_id from public.verification_requests
 where scholar_id = :'scholar_id' order by submitted_at desc limit 1
\gset

-- The subject must not be able to approve themselves, even holding admin.
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', :'scholar_id', 'role', 'authenticated', 'user_role', 'admin')::text,
  true);

select throws_ok(
  $$ select public.decide_verification('$$ || :'request_id' || $$', 'approve') $$,
  '42501', null,
  'a scholar cannot approve their own verification even as an admin'
);

-- Structured reasons are what make rejection causes measurable and appeals fair.
select set_config('request.jwt.claims',
  json_build_object('sub', :'seeker_id', 'role', 'authenticated', 'user_role', 'admin')::text,
  true);

select throws_ok(
  $$ select public.decide_verification('$$ || :'request_id' || $$', 'reject') $$,
  '23514', null,
  'a rejection without a reason code is refused'
);

select lives_ok(
  $$ select public.decide_verification('$$ || :'request_id' || $$', 'approve') $$,
  'a staff member who is not the subject can approve'
);

reset role;

select is(
  (select verification_level::text from public.scholars where id = :'scholar_id'),
  'document_verified',
  'approval raises the verification level in the same transaction'
);

select * from finish();
rollback;
