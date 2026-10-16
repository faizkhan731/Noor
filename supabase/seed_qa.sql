-- ─────────────────────────────────────────────────────────────────────────────
-- Manual-QA accounts. Local only — never run against a deployed database.
--
-- Signing in by *phone* rather than email, because `[auth.sms.test_otp]` maps
-- these numbers to a fixed code and the email channel has no equivalent in this
-- CLI. The result is a one-step sign-in with no mailbox round trip, which is the
-- point: checking the UI should not cost a detour through Mailpit each time.
--
-- The phone is set on the row **here**, so signing in with it matches this
-- existing user instead of creating a fresh one. GoTrue keys on the identity
-- used, so a number that belongs to nobody makes a brand-new account with no
-- roles — which is exactly the confusing outcome this avoids.
--
-- One account per role, deliberately. `getSessionContext` resolves
-- `lowerRole(claimed, actual)` and `readRoleClaim` takes the highest role held,
-- so a single account granted every role is indistinguishable from an admin.
--
-- Empty strings, not NULL, for the token columns: NULL makes GoTrue's scanner
-- fail and the account can never sign in (AGENTS.md).
-- ─────────────────────────────────────────────────────────────────────────────

insert into auth.users (
  id, instance_id, aud, role, email, phone, phone_confirmed_at, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  created_at, updated_at
)
select v.id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       v.email, v.phone, now(), now(),
       '{"provider":"phone","providers":["phone","email"]}'::jsonb,
       jsonb_build_object('full_name', v.name),
       '', '', '', '', now(), now()
  from (values
    ('aaaa0000-0000-4000-8000-000000000001', 'adminfaiz@gmail.com',         '919000000001', 'Faiz (admin)'),
    ('aaaa0000-0000-4000-8000-000000000002', 'adminfaiz+scholar@gmail.com', '919000000002', 'Faiz (scholar)'),
    ('aaaa0000-0000-4000-8000-000000000003', 'adminfaiz+seeker@gmail.com',  '919000000003', 'Faiz (seeker)')
  ) as v(id, email, phone, name)
on conflict (id) do nothing;

-- Identities, so the accounts are reachable by both channels.
insert into auth.identities (provider_id, user_id, identity_data, provider,
                             last_sign_in_at, created_at, updated_at)
select u.id::text, u.id,
       jsonb_build_object('sub', u.id::text, 'phone', u.phone),
       'phone', now(), now(), now()
  from auth.users u
 where u.email like 'adminfaiz%'
on conflict (provider, provider_id) do nothing;

-- `handle_new_user` already created the profile and the default seeker role.
-- Grant the extra roles; the trigger from 0028 restamps the JWT claim.
insert into public.user_roles (user_id, role)
values
  ('aaaa0000-0000-4000-8000-000000000001'::uuid, 'admin'),
  ('aaaa0000-0000-4000-8000-000000000002'::uuid, 'scholar')
on conflict do nothing;

-- Onboarded, so sign-in lands on the role home rather than the chooser each time.
update public.profiles
   set onboarded_at = coalesce(onboarded_at, now())
 where id in (select id from auth.users where email like 'adminfaiz%');

-- ─── Reach the rich seeded accounts by phone too ─────────────────────────────
-- Bilal has a fully populated scholar profile, enquiries and reviews; the empty
-- QA scholar above shows the shape but none of the content. Setting the number
-- on the existing row means phone sign-in lands on *that* account rather than
-- minting a new one.
update auth.users set phone = '919820044556', phone_confirmed_at = now()
 where email = 'bilal@example.test' and phone is null;

update auth.users set phone = '919820099887', phone_confirmed_at = now()
 where email = 'admin@example.test' and phone is null;

update auth.users set phone = '919820011223', phone_confirmed_at = now()
 where email = 'seeker@example.test' and phone is null;
