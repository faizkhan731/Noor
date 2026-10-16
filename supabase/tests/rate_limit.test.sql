-- ═════════════════════════════════════════════════════════════════════════════
-- check_rate_limit() — a rolling window, not a clock window (migration 0047)
--
-- 0011 bucketed hits by `floor(epoch / window) * window`, so a limit of 3 per 15
-- minutes was really 3 per clock quarter-hour: three hits at hh:14:59 and three
-- more at hh:15:00 all went through. These tests pin the property that replaced
-- it — at most `limit` hits in ANY `window`-second span — and the things a
-- rewrite of a security primitive could quietly break: the retry time callers
-- turn into "try again in about N minutes", the refusal not extending its own
-- lockout, key isolation, input validation, pruning, and clear_rate_limits().
--
-- "Earlier" hits are written straight into the table with a past timestamp —
-- exactly the rows check_rate_limit() itself would have written at that moment —
-- so the boundary cases are deterministic rather than dependent on when the
-- suite happens to run.
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(20);

-- The most recent clock-aligned 15-minute boundary: the exact place the fixed
-- window used to reset. `least(…)` keeps the seeded hits inside the trailing
-- window even when the suite runs in the boundary's final seconds.
create temp table t_clock as
select to_timestamp(floor(extract(epoch from clock_timestamp()) / 900) * 900) as boundary;

-- ═══ 1. The boundary burst ═══════════════════════════════════════════════════

-- Three hits one second before the boundary — the full budget, spent in the
-- previous clock window.
insert into public.rate_limits (bucket, identifier, hit_at, expires_at, count)
select 'test:burst', 'k1',
       greatest(c.boundary - interval '1 second', clock_timestamp() - interval '899 seconds')
         + make_interval(secs => g * 0.001),
       greatest(c.boundary - interval '1 second', clock_timestamp() - interval '899 seconds')
         + make_interval(secs => g * 0.001) + interval '900 seconds',
       1
  from t_clock c, generate_series(1, 3) g;

select is(
  (select allowed from public.check_rate_limit('test:burst', 'k1', 3, 900)),
  false,
  'a burst straddling the clock boundary is refused: 3 just before it means none just after'
);

select is(
  (select allowed from public.check_rate_limit('test:burst', 'k1', 3, 900)),
  false,
  'and stays refused on retry — there is no fresh clock window to fall into'
);

select is(
  (select sum(count)::int from public.rate_limits where bucket = 'test:burst' and identifier = 'k1'),
  3,
  'refusals are not recorded, so retrying cannot extend the lockout'
);

-- ═══ 2. The trailing window is exactly the window ════════════════════════════

-- Three hits that are 901 seconds old: outside a 900-second window, however the
-- clock is aligned.
insert into public.rate_limits (bucket, identifier, hit_at, expires_at, count)
select 'test:aged', 'k1',
       clock_timestamp() - interval '901 seconds' + make_interval(secs => g * 0.001),
       clock_timestamp() - interval '1 second' + make_interval(secs => g * 0.001),
       1
  from generate_series(1, 3) g;

select is(
  (select allowed from public.check_rate_limit('test:aged', 'k1', 3, 900)),
  true,
  'hits older than the window no longer count'
);

select is(
  (select count(*)::int from public.rate_limits
    where bucket = 'test:aged' and identifier = 'k1' and expires_at <= clock_timestamp()),
  0,
  'and a check sweeps the expired rows for its own key'
);

-- ═══ 3. Counting from empty ══════════════════════════════════════════════════

select is(
  (select array_agg(allowed order by n)
     from (select n, (public.check_rate_limit('test:fresh', 'k1', 3, 900)).allowed
             from generate_series(1, 4) n) s),
  array[true, true, true, false],
  'from empty: exactly `limit` allowed, then refused'
);

select is(
  (select array_agg(remaining order by n)
     from (select n, (public.check_rate_limit('test:remaining', 'k1', 3, 900)).remaining
             from generate_series(1, 4) n) s),
  array[2, 1, 0, 0],
  'remaining counts down to zero and does not go negative'
);

-- ═══ 4. The retry time is when a slot actually frees ════════════════════════

-- Hits at -600s, -300s, -60s against 3 per 900s. The oldest leaves the window
-- at +300s; that is when one more fits — not the end of a clock window.
insert into public.rate_limits (bucket, identifier, hit_at, expires_at, count)
values
  ('test:reset', 'k1', clock_timestamp() - interval '600 seconds', clock_timestamp() + interval '300 seconds', 1),
  ('test:reset', 'k1', clock_timestamp() - interval '300 seconds', clock_timestamp() + interval '600 seconds', 1),
  ('test:reset', 'k1', clock_timestamp() - interval '60 seconds',  clock_timestamp() + interval '840 seconds', 1);

select ok(
  (select reset_at between clock_timestamp() + interval '295 seconds'
                       and clock_timestamp() + interval '301 seconds'
     from public.check_rate_limit('test:reset', 'k1', 3, 900)),
  'refused: reset_at is when the oldest hit leaves the window (~5 min), not a clock boundary'
);

-- With a limit of 2 the same three hits must shed two before one more fits, so
-- the second-oldest decides.
select ok(
  (select reset_at between clock_timestamp() + interval '595 seconds'
                       and clock_timestamp() + interval '601 seconds'
     from public.check_rate_limit('test:reset', 'k1', 2, 900)),
  'refused over the limit: reset_at waits for enough hits to leave, not just the first'
);

-- A row holding several hits (two at one instant, or a carried-over 0011 row).
insert into public.rate_limits (bucket, identifier, hit_at, expires_at, count)
values ('test:multi', 'k1', clock_timestamp() - interval '100 seconds', clock_timestamp() + interval '800 seconds', 3);

select is(
  (select allowed from public.check_rate_limit('test:multi', 'k1', 3, 900)),
  false,
  'a row with count > 1 counts every hit it holds'
);

select ok(
  (select reset_at between clock_timestamp() + interval '795 seconds'
                       and clock_timestamp() + interval '801 seconds'
     from public.check_rate_limit('test:multi', 'k1', 3, 900)),
  'and its hits all leave the window together'
);

select ok(
  (select reset_at between clock_timestamp() + interval '895 seconds'
                       and clock_timestamp() + interval '901 seconds'
     from public.check_rate_limit('test:single', 'k1', 3, 900)),
  'allowed with no history: the next slot frees one full window from now'
);

-- ═══ 5. Isolation ════════════════════════════════════════════════════════════

select is(
  (select allowed from public.check_rate_limit('test:burst', 'k2', 3, 900)),
  true,
  'another identifier in the same bucket has its own budget'
);

select is(
  (select allowed from public.check_rate_limit('test:other', 'k1', 3, 900)),
  true,
  'the same identifier in another bucket has its own budget'
);

-- ═══ 6. Input validation and grants ══════════════════════════════════════════

select throws_ok(
  $$ select * from public.check_rate_limit('test:bad', 'k1', 0, 900) $$,
  'P0001',
  'check_rate_limit: limit and window must be positive',
  'a zero limit is an error, not "allow everything"'
);

select ok(
  not has_function_privilege('anon', 'public.check_rate_limit(text,text,int,int)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.check_rate_limit(text,text,int,int)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.check_rate_limit(text,text,int,int)', 'EXECUTE'),
  'the limiter is still server-only'
);

-- ═══ 7. Pruning and clearing ═════════════════════════════════════════════════

insert into public.rate_limits (bucket, identifier, hit_at, expires_at, count)
values ('test:prune', 'dead', clock_timestamp() - interval '2 hours', clock_timestamp() - interval '1 hour', 1),
       ('test:prune', 'live', clock_timestamp() - interval '1 minute', clock_timestamp() + interval '1 hour', 1);

select ok(public.prune_rate_limits() >= 1, 'prune_rate_limits() reports what it removed');

select is(
  (select array_agg(identifier order by identifier) from public.rate_limits where bucket = 'test:prune'),
  array['live'],
  'prune_rate_limits() removes expired rows and keeps live ones'
);

select is(
  public.clear_rate_limits('test:burst'),
  4,
  'clear_rate_limits(bucket) still clears that bucket (3 seeded + 1 for k2)'
);

select is(
  (select allowed from public.check_rate_limit('test:burst', 'k1', 3, 900)),
  true,
  'and a cleared key is allowed again'
);

select * from finish();
rollback;
