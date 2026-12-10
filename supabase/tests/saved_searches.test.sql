-- ─────────────────────────────────────────────────────────────────────────────
-- Saved searches — migration 0048
--
-- The action layer normalises and limits, but the database is the boundary:
-- a row is only ever its owner's, the same search cannot be saved twice, a user
-- cannot store arbitrary JSON or unbounded data, and the 25-per-user cap holds
-- however many requests arrive at once.
-- ─────────────────────────────────────────────────────────────────────────────
begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"33333333-3333-4333-8333-333333333301","user_role":"seeker"}';

-- ═══ 1. Owner writes and reads their own ═════════════════════════════════════
select lives_ok(
  $$ insert into public.saved_searches (user_id, label, query)
     values ('33333333-3333-4333-8333-333333333301', 'Hafiz in Lucknow',
             '{"title": ["hafiz"], "city": "lucknow"}') $$,
  'a seeker can save a search of their own'
);

select throws_ok(
  $$ insert into public.saved_searches (user_id, label, query)
     values ('33333333-3333-4333-8333-333333333301', 'Same again',
             '{"city": "lucknow", "title": ["hafiz"]}') $$,
  '23505',
  null,
  'the same search cannot be saved twice — key order does not make it different'
);

select throws_ok(
  $$ insert into public.saved_searches (user_id, label, query)
     values ('11111111-1111-4111-8111-111111111101', 'Not mine', '{"city": "pune"}') $$,
  '42501',
  null,
  'nobody can save a search into someone else''s account'
);

-- ═══ 2. Shape and size ═══════════════════════════════════════════════════════
select throws_ok(
  $$ insert into public.saved_searches (user_id, query)
     values ('33333333-3333-4333-8333-333333333301', '["not", "an", "object"]') $$,
  '23514',
  null,
  'the query must be an object of URL parameters'
);

select throws_ok(
  format(
    $$ insert into public.saved_searches (user_id, query)
       values ('33333333-3333-4333-8333-333333333301', '{"q": "%s"}') $$,
    repeat('x', 3000)
  ),
  '23514',
  null,
  'the query is bounded in size'
);

select throws_ok(
  $$ insert into public.saved_searches (user_id, label, query)
     values ('33333333-3333-4333-8333-333333333301', '   ', '{"city": "agra"}') $$,
  '23514',
  null,
  'a blank label is refused'
);

-- ═══ 3. Another user sees none of it ═════════════════════════════════════════
set local request.jwt.claims =
  '{"sub":"11111111-1111-4111-8111-111111111101","user_role":"scholar"}';

select is(
  (select count(*)::int from public.saved_searches
    where user_id = '33333333-3333-4333-8333-333333333301'),
  0,
  'another user cannot read a seeker''s saved searches'
);

-- ═══ 4. The cap ══════════════════════════════════════════════════════════════
set local request.jwt.claims =
  '{"sub":"33333333-3333-4333-8333-333333333301","user_role":"seeker"}';

-- One already exists from §1; fill to exactly 25.
select lives_ok(
  $$ insert into public.saved_searches (user_id, query)
     select '33333333-3333-4333-8333-333333333301', jsonb_build_object('q', 'cap-' || n)
       from generate_series(1, 24) as n $$,
  'up to 25 saved searches are allowed'
);

select throws_ok(
  $$ insert into public.saved_searches (user_id, query)
     values ('33333333-3333-4333-8333-333333333301', '{"q": "the twenty-sixth"}') $$,
  '23514',
  null,
  'the twenty-sixth is refused by the database, not only by the action'
);

select * from finish();
rollback;
