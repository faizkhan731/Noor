-- ─────────────────────────────────────────────────────────────────────────────
-- booking_counterparty_names() — migration 0029
--
-- Both parties to a booking are entitled to know who they are talking to. They
-- are not entitled to the rest of the profile row, which holds `phone`,
-- `date_of_birth` and `gender`.
--
-- The tempting fix was a relationship-scoped read policy on `profiles`. These
-- tests exist because that fix would have passed a "the name shows up now" check
-- while handing a scholar the seeker's phone number before acceptance — the
-- exact thing PRD TS-1 forbids. So the assertions below are mostly about what
-- the function *cannot* do.
-- ─────────────────────────────────────────────────────────────────────────────
begin;
select plan(11);

-- ── The return type cannot express contact details ──────────────────────────
-- Structural, not behavioural: no data shape, no seeding and no future edit to
-- the body can make this function emit a phone number, because there is nowhere
-- to put one.
select is(
  (select pg_get_function_result(p.oid)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'booking_counterparty_names'),
  'TABLE(user_id uuid, display_name text)',
  'returns id and display name only — no phone, email, date of birth or gender'
);

select ok(
  (select pg_get_function_result(p.oid)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'booking_counterparty_names')
  !~* '(phone|email|birth|gender|address)',
  'no contact-bearing column can appear in the result'
);

-- ── It must be SECURITY DEFINER, and reachable only by signed-in callers ────
select is(
  (select p.prosecdef from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'booking_counterparty_names'),
  true,
  'security definer — profiles is readable only by self and staff, so it has to be'
);

select ok(
  has_function_privilege('authenticated', 'public.booking_counterparty_names()', 'execute'),
  'authenticated may call it'
);

select ok(
  not has_function_privilege('anon', 'public.booking_counterparty_names()', 'execute'),
  'anon may not — otherwise it answers "does this person have bookings" for free'
);

-- ── It is scoped to the caller, and only to the caller ──────────────────────
-- Seeded fixtures: the seeker has an enquiry with the scholar, and the admin is
-- party to neither.
insert into public.bookings (seeker_id, scholar_id, service_id, mode, message)
select '33333333-3333-4333-8333-333333333301',
       '11111111-1111-4111-8111-111111111101',
       (select id from public.services limit 1),
       'online',
       'counterparty name fixture';

set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-4333-8333-333333333301","user_role":"seeker"}';

select isnt_empty(
  $$ select display_name from public.booking_counterparty_names() $$,
  'the seeker learns the name of the scholar they enquired with'
);

select is(
  (select count(*)::int
     from public.booking_counterparty_names()
    where user_id = '33333333-3333-4333-8333-333333333301'),
  0,
  'the caller is never their own counterparty'
);

-- ── Sharing a booking still grants no read on the row ───────────────────────
-- The behavioural half of the catalogue assertions at the bottom, and the one
-- that states the threat directly: this caller *does* share a booking with the
-- scholar, so a relationship-scoped policy would turn this 0 into a 1.
--
-- `marital_status.test.sql` makes a similar-looking assertion and cannot catch
-- this — `seed.sql` seeds no `bookings` rows at all, so its seeker and scholar
-- share no relationship for such a policy to match on, and it would pass green
-- through exactly the widening it appears to guard against.
select is(
  (select count(*)::int from public.profiles
    where id = '11111111-1111-4111-8111-111111111101'),
  0,
  'a counterparty to a booking still cannot read the other party''s profile row'
);

-- A user with no bookings must learn nothing. This is the "no oracle" case: an
-- empty result rather than an error, so it cannot be used to probe either.
--
-- Deliberately an identity that exists nowhere, rather than a seeded account.
-- This assertion first used the admin's id and broke the moment someone signed
-- in as the admin and sent an enquiry by hand — the test was asserting a fact
-- about live data ("this account happens to have no bookings") instead of a
-- property of the function. A uuid belonging to nobody cannot acquire one.
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-8000-00000000dead","user_role":"admin"}';

select is(
  (select count(*)::int from public.booking_counterparty_names()),
  0,
  'a caller with no bookings gets nothing — and holding the admin role does not '
  'let them borrow anyone else''s counterparties'
);

-- ── The underlying policy is untouched ──────────────────────────────────────
-- The whole point of routing through a function is that `profiles` stays shut.
-- If a later change widens it, this fails and the review question gets asked.
-- Counted from `pg_policy.polcmd`, not `pg_policies.cmd`. The view renders a
-- `for all` policy as 'ALL', so a widening written that way grants SELECT while
-- leaving a `cmd = 'SELECT'` count sitting at 1 — which is how this assertion
-- read until it was measured. 'r' is SELECT, '*' is ALL.
select is(
  (select count(*)::int
     from pg_policy pol
     join pg_class c on c.oid = pol.polrelid
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'profiles'
      and pol.polcmd in ('r', '*')),
  1,
  'profiles has exactly one policy granting SELECT — counting `for all` too, '
  'so no relationship-scoped read was added alongside this function'
);

-- A widening needs no new policy at all: appending `or exists (select 1 from
-- public.bookings ...)` to the existing clause leaves every count above
-- unchanged. Matched against the deparsed clause rather than pinned whole,
-- which would fail on harmless reformatting or a PostgreSQL deparse change.
select ok(
  (select pg_get_expr(pol.polqual, pol.polrelid)
     from pg_policy pol
     join pg_class c on c.oid = pol.polrelid
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'profiles'
      and pol.polname = 'profiles_select_self')
  !~* '(exists|booking|request|application|review|message|conversation)',
  'the profiles read clause reaches no other table — self and staff only, with '
  'no relationship folded into it'
);

select * from finish();
rollback;
