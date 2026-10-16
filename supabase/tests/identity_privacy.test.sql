-- ═════════════════════════════════════════════════════════════════════════════
-- Identity privacy — migration 0041
--
-- A contact detail must never become a display name or a public slug. Before
-- 0041 the signup trigger defaulted `full_name` to the email local part or the
-- phone number, the counterparty functions handed that to the other party, and
-- the wizard minted the public slug from it before the typed name was saved.
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

-- Empty-string token columns: NULL makes GoTrue's scanner fail (AGENTS.md).
insert into auth.users (
  instance_id, id, aud, role, email, phone, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
) values
  ('00000000-0000-0000-0000-000000000000', '44444444-4444-4444-8444-444444444401',
   'authenticated', 'authenticated', 'yusuf.qureshi1987@example.test', '919811122233', 'x', now(),
   '{}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', '', '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '44444444-4444-4444-8444-444444444402',
   'authenticated', 'authenticated', 'maryam@example.test', null, 'x', now(),
   '{}'::jsonb, '{"full_name":"Maryam Siddiqui"}'::jsonb, now(), now(), '', '', '', '', '', '', '', '');

-- ─── a. The default name ─────────────────────────────────────────────────────
select is(
  (select full_name from public.profiles where id = '44444444-4444-4444-8444-444444444401'),
  'New member',
  'an email signup with no metadata name gets a placeholder, not its email local part'
);

select is(
  (select full_name from public.profiles where id = '44444444-4444-4444-8444-444444444402'),
  'Maryam Siddiqui',
  'a provider-supplied name still wins'
);

-- ─── b. The guard ────────────────────────────────────────────────────────────
select throws_ok(
  $$ insert into public.scholars (id, slug, status)
     values ('44444444-4444-4444-8444-444444444401', 'yusuf-qureshi1987', 'draft') $$,
  '23514', null,
  'a slug equal to the email local part is refused while the name is not theirs'
);

select throws_ok(
  $$ insert into public.scholars (id, slug, status)
     values ('44444444-4444-4444-8444-444444444401', 'yusuf-98111-22233', 'draft') $$,
  '23514', null,
  'a slug carrying the owner''s phone digits is refused, even split across segments'
);

select throws_ok(
  $$ insert into public.scholars (id, slug, status)
     values ('44444444-4444-4444-8444-444444444401', 'call-me-5550001234', 'draft') $$,
  '23514', null,
  'any phone-shaped run of seven or more digits is refused'
);

select lives_ok(
  $$ insert into public.scholars (id, slug, status)
     values ('44444444-4444-4444-8444-444444444402', 'maryam-siddiqui', 'draft') $$,
  'a name-derived slug that contains the local part is fine when the typed name extends it'
);

-- ─── c. refresh_draft_slug ───────────────────────────────────────────────────
insert into public.scholars (id, slug, status)
values ('44444444-4444-4444-8444-444444444401', 'scholar-abcdefgh', 'draft');

set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-8444-444444444401","user_role":"scholar"}';

-- Still the placeholder name: nothing worth deriving, the opaque slug stays.
select is(
  public.refresh_draft_slug(),
  'scholar-abcdefgh',
  'the signup placeholder is not a name: the opaque slug stays'
);

update public.profiles set full_name = 'Yusuf Qureshi'
 where id = '44444444-4444-4444-8444-444444444401';

select is(
  public.refresh_draft_slug(),
  'yusuf-qureshi',
  'once the typed name is saved, the draft slug is re-derived from it'
);

select is(
  public.refresh_draft_slug(),
  'yusuf-qureshi',
  'an unchanged name leaves the slug alone (autosave does not churn it)'
);

-- A name that is exactly the email local part is indistinguishable from the
-- old default, so it falls back to an opaque slug rather than publishing it.
update public.profiles set full_name = 'yusuf.qureshi1987'
 where id = '44444444-4444-4444-8444-444444444401';

select matches(
  public.refresh_draft_slug(),
  '^yusuf-qureshi$',
  'a name equal to the email local part keeps the previous safe slug'
);

update public.profiles set full_name = 'Shaykh Yusuf Qureshi'
 where id = '44444444-4444-4444-8444-444444444401';

reset role;
-- Published once: the URL is now somebody's bookmark and must not move.
update public.scholars set published_at = now()
 where id = '44444444-4444-4444-8444-444444444401';

set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-8444-444444444401","user_role":"scholar"}';

select is(
  public.refresh_draft_slug(),
  'yusuf-qureshi',
  'a slug that has ever been published is never re-derived'
);

reset role;

-- ─── Grants ──────────────────────────────────────────────────────────────────
select ok(
  not has_function_privilege('authenticated', 'public.slug_exposes_contact(text, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.slug_exposes_contact(text, uuid)', 'execute'),
  'slug_exposes_contact is not callable by clients — it would be an oracle over auth.users'
);

select ok(
  not has_function_privilege('authenticated', 'public.rederive_draft_slug(uuid)', 'execute'),
  'the id-taking worker is not callable by clients'
);

select ok(
  has_function_privilege('authenticated', 'public.refresh_draft_slug()', 'execute')
  and not has_function_privilege('anon', 'public.refresh_draft_slug()', 'execute'),
  'refresh_draft_slug is for signed-in callers only'
);

select * from finish();
rollback;
