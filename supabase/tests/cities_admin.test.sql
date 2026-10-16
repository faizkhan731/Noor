-- ═════════════════════════════════════════════════════════════════════════════
-- Administering cities  (migration 0038, docs/04 §18, docs/10 §3)
--
-- `cities` went from service-role-only to admin-writable, which moved four
-- invariants out of code review and into the database. This file is the proof that
-- they are actually there, and that the write path is authorised by RLS rather than
-- by the function that happens to perform the write.
--
-- The functional assertions run as `authenticated` with a real JWT claim, not as
-- `postgres`: a superuser bypasses both RLS and grants, so a test written that way
-- would pass against a table with no policies at all.
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(29);

-- ─── 1. The two gates exist, and both of them ────────────────────────────────
-- AGENTS.md: a new write path needs BOTH a policy and a GRANT. Policies alone give
-- `permission denied`; grants alone give a data leak.
select is(
  (select count(*)::int from pg_policies
    where schemaname = 'public' and tablename = 'cities'
      and policyname in ('cities_admin_insert', 'cities_admin_update', 'cities_staff_read')),
  3,
  'cities has the staff read policy and both admin write policies'
);

select ok(
  has_table_privilege('authenticated', 'public.cities', 'INSERT')
  and has_table_privilege('authenticated', 'public.cities', 'UPDATE'),
  'authenticated holds INSERT and UPDATE on cities — the grant half of the gate'
);

select ok(
  has_sequence_privilege('authenticated', 'public.cities_id_seq', 'USAGE'),
  'and USAGE on cities_id_seq, without which every INSERT fails as a sequence error'
);

-- ─── 2. Deleting a city is impossible, from both directions ──────────────────
select is_empty(
  $$ select policyname from pg_policies
      where schemaname = 'public' and tablename = 'cities' and cmd = 'DELETE' $$,
  'no DELETE policy on cities — a city is deactivated, never deleted'
);

select ok(
  not has_table_privilege('authenticated', 'public.cities', 'DELETE')
  and not has_table_privilege('anon', 'public.cities', 'DELETE'),
  'and no DELETE grant either, so neither gate alone can be opened by accident'
);

select ok(
  not has_table_privilege('anon', 'public.cities', 'INSERT')
  and not has_table_privilege('anon', 'public.cities', 'UPDATE'),
  'anon cannot write to cities at all'
);

-- ─── 3. The slug is a path segment, enforced by the table ────────────────────
select ok(
  (select p.provolatile = 'i' from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'is_reserved_path_slug'),
  'is_reserved_path_slug is IMMUTABLE — which is what makes it legal in a CHECK'
);

select throws_ok(
  $$ insert into public.cities (state_id, country_id, name, slug)
     values (1, 1, 'Bad Slug', 'New Delhi') $$,
  '23514',
  null,
  'a slug with a space is refused — it would produce %20 in the sitemap and the canonical'
);

select throws_ok(
  $$ insert into public.cities (state_id, country_id, name, slug)
     values (1, 1, 'Bad Slug', 'sitemap.xml') $$,
  '23514',
  null,
  'a slug containing a dot is refused'
);

select throws_ok(
  $$ insert into public.cities (state_id, country_id, name, slug)
     values (1, 1, 'Reserved', 'scholars') $$,
  '23514',
  null,
  'a slug that collides with a reserved path segment is refused'
);

select throws_ok(
  $$ insert into public.cities (state_id, country_id, name, slug)
     values (1, 1, 'X', 'single-letter-name') $$,
  '23514',
  null,
  'a one-character name is refused — it is rendered as the page h1 and in every title'
);

-- ─── 4. The slug is globally unique, not merely unique per state ─────────────
-- The reason this matters: `getCityBySlug()` resolves a bare slug with
-- `.maybeSingle()`, so a second row would make BOTH city pages render "we do not
-- have that city". Two states, one slug — legal before 0038.
select throws_ok(
  $$ insert into public.cities (state_id, country_id, name, slug)
     select s.id, s.country_id, 'Second Lucknow', 'lucknow'
       from public.states s where s.slug = 'maharashtra' $$,
  '23505',
  null,
  'the same slug in a different state is refused — the URL space is flat on city slug'
);

-- ─── 5. country_id is derived, never trusted ─────────────────────────────────
-- 99999 is not a country id. The FK would refuse it; the trigger replaces it first.
insert into public.cities (state_id, country_id, name, slug)
select s.id, 99999, 'Derived Country', 'derived-country-test'
  from public.states s where s.slug = 'uttar-pradesh';

select is(
  (select country_id from public.cities where slug = 'derived-country-test'),
  (select country_id from public.states where slug = 'uttar-pradesh'),
  'country_id is overwritten from the state, so a city cannot sit under the wrong /[country]/ prefix'
);

select throws_ok(
  $$ insert into public.cities (state_id, country_id, name, slug)
     values (99999, 1, 'Orphan', 'orphan-city-test') $$,
  '23503',
  null,
  'a city under a state that does not exist is refused by the trigger'
);

-- ─── 6. A city that staff can see and the public cannot ──────────────────────
insert into public.cities (state_id, country_id, name, slug, is_active)
select s.id, s.country_id, 'Pgtap Hidden', 'pgtap-hidden', false
  from public.states s where s.slug = 'uttar-pradesh';

set local role authenticated;

-- ─── 7. A seeker: no write, and the reader gives them nothing extra ──────────
-- `admin_list_cities()` is `security invoker` on purpose. A seeker holds EXECUTE,
-- so if the function were the boundary this would leak; because RLS is the
-- boundary, they see exactly what `ref_read_cities` already gives them.
set local request.jwt.claims =
  '{"sub":"33333333-3333-4333-8333-333333333301","user_role":"seeker"}';

select is(
  (select count(*)::int from public.admin_list_cities(p_search => 'pgtap-hidden')),
  0,
  'a seeker calling admin_list_cities does NOT see an inactive city — RLS is the boundary, not the function'
);

select isnt_empty(
  $$ select id from public.admin_list_cities(p_search => 'lucknow') $$,
  'but does see an active one, so the empty result above is the policy and not a broken grant'
);

select throws_ok(
  $$ select public.admin_upsert_city(
       p_state_id => 1, p_name => 'Seeker City', p_slug => 'seeker-city') $$,
  '42501',
  null,
  'a seeker cannot create a city — cities_admin_insert refuses the row'
);

-- ─── 8. A moderator: reads the row, cannot change it ─────────────────────────
set local request.jwt.claims =
  '{"sub":"22222222-2222-4222-8222-222222222203","user_role":"moderator"}';

select isnt_empty(
  $$ select id from public.admin_list_cities(p_search => 'pgtap-hidden') $$,
  'a moderator DOES see the inactive city — cities_staff_read, which the console depends on'
);

select throws_ok(
  $$ select public.admin_upsert_city(
       p_state_id => 1, p_name => 'Moderator City', p_slug => 'moderator-city') $$,
  '42501',
  null,
  'a moderator cannot create a city — editing the platform geography is admin-only'
);

select throws_ok(
  $$ select public.admin_upsert_city(
       p_id => (select id from public.cities where slug = 'pgtap-hidden'),
       p_state_id => 1, p_name => 'Renamed', p_slug => 'pgtap-hidden') $$,
  '42501',
  null,
  'nor edit one: zero rows matched by cities_admin_update is reported as a refusal, not as success'
);

-- ─── 9. An admin: the whole write path ───────────────────────────────────────
set local request.jwt.claims =
  '{"sub":"22222222-2222-4222-8222-222222222201","user_role":"admin"}';

select ok(
  (select public.admin_upsert_city(
     p_state_id   => (select id from public.states where slug = 'uttar-pradesh'),
     p_name       => '  Bareilly  ',
     p_slug       => 'BAREILLY',
     p_population => 903668,
     p_lat        => 28.367,
     p_lng        => 79.4304
   )) is not null,
  'an admin can create a city'
);

select results_eq(
  $$ select name, slug, round(lat::numeric, 4), round(lng::numeric, 4)
       from public.admin_list_cities(p_search => 'bareilly') $$,
  $$ values ('Bareilly'::text, 'bareilly'::text, 28.3670::numeric, 79.4304::numeric) $$,
  'name is trimmed, slug is lower-cased, and the coordinates round-trip through the geography'
);

select is(
  (select country_slug from public.admin_list_cities(p_search => 'bareilly')),
  'india',
  'and it lands under the right country without the caller supplying one'
);

-- Coordinates can be removed. This is the case a "null means leave alone" patch
-- function could not express, and it matters: a city with wrong coordinates must be
-- removable from the prayer picker (0019) without deleting the city.
-- A DO block rather than a bare `select f()`, which would emit a result row into the
-- TAP stream.
do $$
begin
  perform public.admin_upsert_city(
    p_id         => (select id from public.cities where slug = 'bareilly'),
    p_state_id   => (select id from public.states where slug = 'uttar-pradesh'),
    p_name       => 'Bareilly',
    p_slug       => 'bareilly',
    p_population => 903668
  );
end $$;

select is(
  (select lat from public.admin_list_cities(p_search => 'bareilly')),
  null,
  'clearing the coordinates removes the position rather than leaving the old one'
);

select throws_ok(
  $$ select public.admin_upsert_city(
       p_state_id => 1, p_name => 'Half Position', p_slug => 'half-position', p_lat => 10) $$,
  '22023',
  null,
  'a latitude with no longitude is refused — half a position puts the prayer widget in the sea'
);

select throws_ok(
  $$ select public.admin_upsert_city(
       p_state_id => 1, p_name => 'Off World', p_slug => 'off-world',
       p_lat => 999, p_lng => 999) $$,
  '22003',
  null,
  'coordinates outside the valid range are refused'
);

-- ─── 10. Even an admin cannot delete ─────────────────────────────────────────
select throws_ok(
  $$ delete from public.cities where slug = 'bareilly' $$,
  '42501',
  null,
  'an admin cannot delete a city — the grant is absent, so this is refused before RLS is consulted'
);

-- ─── 11. Deactivation is the reversible operation that replaces it ───────────
select lives_ok(
  $$ select public.admin_upsert_city(
       p_id => (select id from public.cities where slug = 'bareilly'),
       p_state_id => (select id from public.states where slug = 'uttar-pradesh'),
       p_name => 'Bareilly', p_slug => 'bareilly', p_is_active => false) $$,
  'an admin can deactivate a city, which is what takes it off the public tree'
);

reset role;

select is(
  (select is_active from public.cities where slug = 'bareilly'),
  false,
  'and the row survives with every foreign key reference intact'
);

select * from finish();
rollback;
