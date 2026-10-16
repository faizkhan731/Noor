-- ─────────────────────────────────────────────────────────────────────────────
-- Marital status — migration 0030
--
-- Self-declared, optional, published on listed scholar profiles. The assertions
-- that matter are about the two ways an optional published field goes wrong:
-- becoming non-optional by accident, and becoming visible to people who should
-- not see it.
-- ─────────────────────────────────────────────────────────────────────────────
begin;
select plan(7);

-- ── Optional, and stays optional ────────────────────────────────────────────
select col_is_null(
  'public', 'profiles', 'marital_status',
  'marital_status is nullable — "not stated" must stay expressible'
);

select is(
  (select column_default from information_schema.columns
    where table_name = 'profiles' and column_name = 'marital_status'),
  null,
  'no default — a default would publish a claim the scholar never made'
);

select set_eq(
  $$ select unnest(enum_range(null::public.marital_status_t))::text $$,
  $$ values ('single'), ('married'), ('divorced'), ('widowed') $$,
  'the enum covers the four real states'
);

-- ── Published on the public profile ─────────────────────────────────────────
select is(
  (select marital_status::text from public.scholar_public_profile('hafiz-bilal-ahmed')),
  'married',
  'a stated status reaches the public profile'
);

-- And NULL survives the round trip as NULL, rather than arriving as a string or
-- a default. This is the case the seed leaves unset on purpose.
select is(
  (select marital_status from public.scholar_public_profile('mufti-zaid-rahmani')),
  null,
  'an unstated status comes back NULL, not coerced to a value'
);

-- ── Not readable any other way ──────────────────────────────────────────────
-- `profiles` is self-read only, so the column is invisible except through the
-- function above. If a policy is ever widened, this fails.
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"33333333-3333-4333-8333-333333333301","user_role":"seeker"}';

select is(
  (select count(*)::int from public.profiles
    where id = '11111111-1111-4111-8111-111111111101'),
  0,
  'a seeker cannot read a scholar''s profile row directly — only the function'
);

select is(
  (select marital_status::text from public.scholar_public_profile('hafiz-bilal-ahmed')),
  'married',
  'but the published function still works for them'
);

select * from finish();
rollback;
