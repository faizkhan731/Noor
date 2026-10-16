-- ═════════════════════════════════════════════════════════════════════════════
-- Suspension (0017, 0036)
--
-- `docs/09-auth-flow.md` §8 promised that suspension revokes sessions "now". For
-- four milestones it did not: the action layer called
-- `auth.admin.signOut(userId, 'global')`, and `GoTrueAdminApi.signOut(jwt, scope)`
-- takes an *access token*, not a user id — so every call earned a 403 `bad_jwt`,
-- one copy of the action logged it and moved on, and the documentation went on
-- listing it as the control against stale privileges.
--
-- That defect was invisible because nothing asserted the invariant. This file
-- asserts it. If the session delete is ever dropped from `suspend_user()` — by a
-- migration recreating the function from the 0017 ancestor, which is exactly how
-- this class of regression happens here — these tests fail.
--
-- Sessions are inserted directly rather than obtained by signing in: pgTAP runs in
-- a rolled-back transaction with no HTTP available, and `auth.sessions` is the
-- table GoTrue itself checks the `session_id` claim against, so a row here is the
-- thing that matters.
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

-- ─── Fixtures ────────────────────────────────────────────────────────────────
-- The subject is the *last* scholar by slug, deliberately: `trust_rail.test.sql`
-- and `document_expiry.test.sql` both claim the first one, and a shared subject
-- across files is how independent suites start depending on each other.
select
  (select id from public.scholars order by slug desc limit 1) as subject_id,
  (select id from public.scholars order by slug asc limit 1) as bystander_id,
  (select ur.user_id from public.user_roles ur where ur.role = 'admin' limit 1) as staff_id
\gset

-- Two sessions for the subject (a laptop and a phone — the whole point of a global
-- revoke) and one for an unrelated account, which must survive.
insert into auth.sessions (id, user_id, created_at, updated_at)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', :'subject_id', now(), now()),
  ('aaaaaaaa-0000-4000-8000-000000000002', :'subject_id', now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000001', :'bystander_id', now(), now());

insert into auth.refresh_tokens (token, user_id, session_id, revoked, created_at, updated_at)
values
  ('noor-test-refresh-1', :'subject_id',   'aaaaaaaa-0000-4000-8000-000000000001', false, now(), now()),
  ('noor-test-refresh-2', :'subject_id',   'aaaaaaaa-0000-4000-8000-000000000002', false, now(), now()),
  ('noor-test-refresh-3', :'bystander_id', 'bbbbbbbb-0000-4000-8000-000000000001', false, now(), now());

-- Make sure the subject is listed, so the unlisting is observable.
update public.scholars set status = 'listed' where id = :'subject_id';
update public.profiles set suspended_at = null, suspended_reason = null where id = :'subject_id';

select is(
  (select count(*)::int from auth.sessions
    where id in ('aaaaaaaa-0000-4000-8000-000000000001',
                 'aaaaaaaa-0000-4000-8000-000000000002')),
  2,
  'the fixture starts with two live sessions for the subject'
);

-- ─── Only staff, and never yourself ──────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', :'subject_id', 'role', 'authenticated', 'user_role', 'seeker')::text,
  true);

select throws_ok(
  $$ select public.suspend_user('$$ || :'subject_id' || $$', 'because', true) $$,
  '42501', null,
  'an ordinary signed-in user cannot suspend anybody'
);

select set_config('request.jwt.claims',
  json_build_object('sub', :'staff_id', 'role', 'authenticated', 'user_role', 'admin')::text,
  true);

select throws_ok(
  $$ select public.suspend_user('$$ || :'staff_id' || $$', 'because', true) $$,
  '42501', null,
  'staff cannot suspend their own account — no self-lockout, no self-cover'
);

-- `authenticated` has no SELECT on `auth.sessions` (and must not — that grant is
-- exactly the leak this schema is protected from), so counting them means dropping
-- back to the owning role first. The suspension itself works from `authenticated`
-- because `suspend_user()` is `security definer`.
reset role;
select is(
  (select count(*)::int from auth.sessions
    where id in ('aaaaaaaa-0000-4000-8000-000000000001',
                 'aaaaaaaa-0000-4000-8000-000000000002')),
  2,
  'a refused suspension revokes nothing'
);

-- ─── The suspension ──────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', :'staff_id', 'role', 'authenticated', 'user_role', 'admin')::text,
  true);

select lives_ok(
  $$ select public.suspend_user('$$ || :'subject_id' || $$', 'Safeguarding concern', true) $$,
  'a moderator or admin who is not the subject can suspend'
);

reset role;
select set_config('request.jwt.claims', null, true);

select isnt(
  (select suspended_at from public.profiles where id = :'subject_id'),
  null,
  'the profile is flagged'
);

select is(
  (select status::text from public.scholars where id = :'subject_id'),
  'suspended',
  'the listing is pulled in the same transaction'
);

-- The assertion this file exists for.
select is(
  (select count(*)::int from auth.sessions where user_id = :'subject_id'),
  0,
  'every GoTrue session for the subject is deleted — this is what makes an outstanding access token stop working'
);

select is(
  (select count(*)::int from auth.refresh_tokens where user_id = :'subject_id'::text),
  0,
  'the refresh chain goes with it, so the session cannot be re-minted'
);

-- Asserted on the row this file inserted, not on a count for the whole account.
-- The bystander is the alphabetically-first scholar, which is also the account
-- `tests/e2e/auth.setup.ts` signs in as — so after an E2E run it legitimately holds
-- a real session too, and a `count = 1` here failed for a reason that had nothing to
-- do with the invariant. A fixture-sensitive assertion reads as a broken guarantee.
select is(
  (select count(*)::int from auth.sessions
    where id = 'bbbbbbbb-0000-4000-8000-000000000001'),
  1,
  'an unrelated account keeps its session — the revoke is scoped to the subject'
);

select is(
  (select count(*)::int from auth.refresh_tokens where token = 'noor-test-refresh-3'),
  1,
  'and keeps its refresh token'
);

select is(
  (select count(*)::int from public.audit_log
    where action = 'user.suspend' and subject_id = :'subject_id'::text),
  1,
  'the suspension is audited, with the actor'
);

-- ─── Restoring ───────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', :'staff_id', 'role', 'authenticated', 'user_role', 'admin')::text,
  true);

select lives_ok(
  $$ select public.suspend_user('$$ || :'subject_id' || $$', '', false) $$,
  'restoring needs no reason'
);

reset role;
select set_config('request.jwt.claims', null, true);

select is(
  (select status::text from public.scholars where id = :'subject_id'),
  'suspended',
  'restoring does NOT auto-relist — coming back is the scholar''s decision, not ours'
);

select * from finish();
rollback;
