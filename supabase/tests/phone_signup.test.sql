-- ─────────────────────────────────────────────────────────────────────────────
-- Phone signup — migration 0031
--
-- `profiles.full_name` is NOT NULL and `auth.users.email` is nullable, so a
-- signup with no email address made `handle_new_user` raise a not-null violation
-- and rolled the whole signup back. These assertions exist because that failure
-- was invisible until phone auth was switched on: there had never been a way to
-- create a user without an email, so nothing exercised the NULL branch.
-- ─────────────────────────────────────────────────────────────────────────────
begin;
select plan(6);

-- ── A signup with no email at all ───────────────────────────────────────────
-- Empty-string token columns are required: NULL makes GoTrue's scanner fail and
-- the account can never sign in (see AGENTS.md).
insert into auth.users (
  id, instance_id, aud, role, phone, phone_confirmed_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  created_at, updated_at
) values (
  '00000000-0000-4000-8000-0000000000f1', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', '919999000001', null,
  '{"provider":"phone","providers":["phone"]}'::jsonb, '{}'::jsonb,
  '', '', '', '', now(), now()
);

select isnt_empty(
  $$ select id from public.profiles where id = '00000000-0000-4000-8000-0000000000f1' $$,
  'a phone-only signup creates a profile rather than raising a not-null violation'
);

-- Not the number. `full_name` is returned to counterparties by
-- booking_counterparty_names() and friends, so the 0031 default of "the phone
-- number" handed it to a scholar before acceptance (PRD TS-1). Migration 0041.
select is(
  (select full_name from public.profiles where id = '00000000-0000-4000-8000-0000000000f1'),
  'New member',
  'with no email and no metadata name, a neutral placeholder stands in — never the number'
);

select is(
  (select phone from public.profiles where id = '00000000-0000-4000-8000-0000000000f1'),
  '919999000001',
  'the number is copied onto the profile'
);

-- Not yet confirmed, so not yet verified. The insert above deliberately left
-- `phone_confirmed_at` NULL, which is the state GoTrue actually inserts in.
select is(
  (select phone_verified from public.profiles where id = '00000000-0000-4000-8000-0000000000f1'),
  false,
  'an unconfirmed number is not recorded as verified'
);

-- ── Confirmation arrives in a later UPDATE ──────────────────────────────────
-- This is the whole reason a second trigger exists: GoTrue stamps
-- phone_confirmed_at *after* the insert, so an AFTER INSERT trigger can only ever
-- see NULL and would leave every verified phone marked unverified.
update auth.users
   set phone_confirmed_at = now()
 where id = '00000000-0000-4000-8000-0000000000f1';

select is(
  (select phone_verified from public.profiles where id = '00000000-0000-4000-8000-0000000000f1'),
  true,
  'confirming the number flips phone_verified — the INSERT trigger cannot do this'
);

-- ── A metadata name still wins ──────────────────────────────────────────────
insert into auth.users (
  id, instance_id, aud, role, phone,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  created_at, updated_at
) values (
  '00000000-0000-4000-8000-0000000000f2', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', '919999000002',
  '{"provider":"phone","providers":["phone"]}'::jsonb,
  '{"full_name":"Bilqis Ahmed"}'::jsonb,
  '', '', '', '', now(), now()
);

select is(
  (select full_name from public.profiles where id = '00000000-0000-4000-8000-0000000000f2'),
  'Bilqis Ahmed',
  'a supplied name is preferred over the phone-number fallback'
);

select * from finish();
rollback;
