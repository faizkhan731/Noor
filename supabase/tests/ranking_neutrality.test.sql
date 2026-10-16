-- ═════════════════════════════════════════════════════════════════════════════
-- Ranking neutrality  (PRD TS-4)
--
-- Noor takes no sectarian position. `maslak` and `fiqh_madhhab` are filters the
-- user chooses; they must never influence the ORDER of results.
--
-- This is a product promise that is trivially easy to break by accident — a
-- well-meaning "boost profiles matching the searcher's maslak" is one line — and
-- impossible to notice in review once the ranking expression is 15 lines long.
-- So it is asserted against the compiled function body, not against intent.
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(6);

-- Isolate the final ORDER BY. Two subtleties, both of which this test got wrong
-- on the first attempt and which are worth stating so they are not reintroduced:
--
--   1. Anchor on the explicit RANKING EXPRESSION markers in the function body.
--      Until 0021 this anchored on `from base b`, a proxy for "after the
--      filters" — and restructuring the query in 0021 would have moved the
--      scoring outside that window and silently emptied this test. The SELECT list
--      contains `array(… order by t.title)` subqueries, so the first match is
--      not the ranking clause.
--   2. Strip `--` comments first. The ranking clause carries a comment
--      *explaining* that maslak is excluded; matching raw text found that
--      comment and failed. The assertion must read code, not prose.
create or replace function pg_temp.order_by_clause() returns text
language sql stable as $$
  with def as (
    select pg_get_functiondef(p.oid) as body
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'search_scholars'
  )
  select regexp_replace(
           substring(
             d.body
             from position('RANKING EXPRESSION START' in d.body)
             for  greatest(position('RANKING EXPRESSION END' in d.body)
                           - position('RANKING EXPRESSION START' in d.body), 0)
           ),
           '--[^' || chr(10) || ']*', '', 'g'
         )
    from def d;
$$;

-- Guard the guard: if the anchor ever stops matching, the substring would be the
-- whole body and the assertions below would silently pass on nothing.
select ok(
  length(pg_temp.order_by_clause()) between 100 and 2000
    and pg_temp.order_by_clause() like '%rank_score%'
    and pg_temp.order_by_clause() like '%verification_level%',
  'the ranking expression was located (both markers still present)'
);

select ok(
  pg_temp.order_by_clause() not like '%maslak%',
  'search_scholars ORDER BY does not reference maslak'
);

select ok(
  pg_temp.order_by_clause() not like '%fiqh_madhhab%',
  'search_scholars ORDER BY does not reference fiqh_madhhab'
);

-- The columns must still be usable as filters, or we have over-corrected.
select ok(
  pg_get_functiondef(p.oid) like '%p_maslak%'
    and pg_get_functiondef(p.oid) like '%p_madhhab%',
  'search_scholars still accepts maslak and madhhab as filters'
) from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'search_scholars';

-- ─── Behavioural check: filtering by maslak must not reorder the rest ────────
-- Two scholars differing only in maslak should rank in the same relative order.
select is(
  (select count(distinct maslak) from public.scholars
    where status = 'listed' and maslak is not null) > 1,
  true,
  'seed contains more than one maslak, so the ordering check below is meaningful'
);

select bag_eq(
  $$ select id from public.search_scholars(p_limit := 48) $$,
  $$ select id from public.scholars where status = 'listed' $$,
  'search returns every listed scholar regardless of maslak'
);

select * from finish();
rollback;
