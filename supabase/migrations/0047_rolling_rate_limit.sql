-- ═════════════════════════════════════════════════════════════════════════════
-- 0047 · Rate limits are rolling windows, not clock quarter-hours
--
-- 0011 bucketed every hit into `floor(epoch / window) * window`. That is a fixed
-- window aligned to the clock, so "3 per 15 minutes" really meant "3 per clock
-- quarter-hour": three OTP requests at 10:14:59 and three more at 10:15:00 were
-- all allowed — six inside two seconds, double the stated limit, for every
-- limiter in the app (OTP per IP and per identifier, enquiries, the per-pair
-- enquiry cap, reports, uploads, account deletion …). The "try again in about N
-- minutes" message was also wrong in the other direction: it named the end of
-- the clock window, not the moment a slot actually frees up.
--
-- Now a sliding log. Each *allowed* hit is one row; a check counts the hits in
-- the last `p_window_sec` seconds, ending now. That is the stated limit over
-- every window, wherever it starts — a burst across any boundary is capped at
-- the limit, because there is no boundary.
--
-- Properties kept from 0011:
--
--   * **Atomic.** A per-key transaction-scoped advisory lock serialises the
--     count-then-insert for one (bucket, identifier). Two concurrent requests
--     for the same key cannot both observe `limit - 1`; requests for different
--     keys never wait on each other.
--   * **Cheap.** The count is a range scan of the primary key, bounded by the
--     limit (denied hits are not stored, so a key never holds more than `limit`
--     live rows). Expired rows for the key are deleted in the same call, so an
--     active key cannot accumulate history.
--   * **Fail-closed.** Unchanged — that lives in the caller
--     (`lib/rate-limit`, `features/auth/otp-limits.ts`), which denies on any
--     error, and `check_rate_limit` still raises on a non-positive limit.
--   * **Server-only.** Same signature, same grants: service_role only.
--
-- Denied hits are deliberately *not* recorded. Recording them would let a client
-- that keeps retrying extend its own lockout indefinitely (every refusal would
-- refill the window), and the retry hint would be a lie. Not recording them
-- costs nothing: a refused request did not get through, so it consumed nothing.
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── Table: one row per allowed hit ──────────────────────────────────────────
-- `window_start` becomes `hit_at`: under a sliding log the column is the moment
-- of the hit, and keeping the old name would describe an algorithm that no
-- longer exists. `count` stays: two hits on one key at the same microsecond
-- share a row rather than colliding on the primary key, and the 0011 rows carried
-- over below already hold counts greater than one.
alter table public.rate_limits rename column window_start to hit_at;

-- When the row stops counting against *any* window it was recorded under. Only
-- pruning reads it; the check itself always uses the caller's window.
alter table public.rate_limits add column expires_at timestamptz;

-- Rows from 0011 are fixed-window counters keyed by window start. They are kept,
-- not truncated — a deploy must not hand every caller a fresh budget. Stamping
-- them at their window start is the lenient reading (the real hits were at or
-- after it) and they age out within a day, the longest window in use.
update public.rate_limits set expires_at = hit_at + interval '1 day';

alter table public.rate_limits alter column expires_at set not null;
alter table public.rate_limits alter column count set default 1;

drop index if exists public.rate_limits_sweep_ix;
create index rate_limits_expiry_ix on public.rate_limits (expires_at);

comment on table public.rate_limits is
  'Sliding-log rate limiter (0047). One row per allowed hit; check_rate_limit() counts hits in the trailing window. Server-only: no policy grants a client anything.';

-- ─── The check ───────────────────────────────────────────────────────────────
create or replace function public.check_rate_limit(
  p_bucket     text,
  p_identifier text,
  p_limit      int,
  p_window_sec int
)
returns table (allowed boolean, remaining int, reset_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now    timestamptz := clock_timestamp();
  v_window interval;
  v_since  timestamptz;
  v_used   int;
  v_reset  timestamptz;
begin
  if p_limit is null or p_window_sec is null or p_limit <= 0 or p_window_sec <= 0 then
    raise exception 'check_rate_limit: limit and window must be positive';
  end if;

  v_window := make_interval(secs => p_window_sec);
  v_since  := v_now - v_window;

  -- One key at a time. Transaction-scoped, so it is released when the RPC's
  -- transaction ends — there is no unlock to forget. The two-key form hashes
  -- bucket and identifier separately, so ('a:b', 'c') and ('a', 'b:c') do not
  -- share a lock by construction. (Not a concatenation with a NUL separator:
  -- Postgres text cannot hold NUL, and that version raised on every call — which
  -- the fail-closed callers would have turned into "too many attempts" for
  -- everyone.) A hash collision only serialises two unrelated keys; it cannot
  -- merge their counts, which are read by exact match below.
  perform pg_advisory_xact_lock(hashtext(p_bucket), hashtext(p_identifier));

  -- Housekeeping for this key only: what can no longer count against anything.
  delete from public.rate_limits r
   where r.bucket = p_bucket
     and r.identifier = p_identifier
     and r.expires_at <= v_now;

  select coalesce(sum(r.count), 0)::int
    into v_used
    from public.rate_limits r
   where r.bucket = p_bucket
     and r.identifier = p_identifier
     and r.hit_at > v_since;

  if v_used >= p_limit then
    -- Refused, and not recorded. The retry time is the moment enough of the
    -- oldest hits leave the window for one more to fit: walk the live hits
    -- oldest-first and take the first whose expiry brings the total under the
    -- limit.
    select h.hit_at + v_window
      into v_reset
      from (
        select r.hit_at,
               sum(r.count) over (order by r.hit_at rows unbounded preceding) as running
          from public.rate_limits r
         where r.bucket = p_bucket
           and r.identifier = p_identifier
           and r.hit_at > v_since
      ) h
     where v_used - h.running < p_limit
     order by h.hit_at
     limit 1;

    return query select false, 0, coalesce(v_reset, v_now + v_window);
    return;
  end if;

  insert into public.rate_limits (bucket, identifier, hit_at, expires_at, count)
  values (p_bucket, p_identifier, v_now, v_now + v_window, 1)
  on conflict (bucket, identifier, hit_at)
  do update set count = public.rate_limits.count + 1,
                expires_at = greatest(public.rate_limits.expires_at, excluded.expires_at);

  -- Allowed. `reset_at` is when the next slot frees up — the oldest live hit
  -- leaving the window (which is this one, if it is the only one).
  select min(r.hit_at) + v_window
    into v_reset
    from public.rate_limits r
   where r.bucket = p_bucket
     and r.identifier = p_identifier
     and r.hit_at > v_since;

  return query select true, greatest(p_limit - v_used - 1, 0), v_reset;
end;
$$;

-- Grants are unchanged by CREATE OR REPLACE, but restated so this file reads as
-- the whole contract: server-only.
revoke execute on function public.check_rate_limit(text, text, int, int)
  from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, text, int, int) to service_role;

comment on function public.check_rate_limit(text, text, int, int) is
  'Sliding-window limiter (0047): allows at most p_limit hits in any p_window_sec-second span. Records only allowed hits. reset_at = when the next slot frees. Server-only.';

-- ─── Pruning ─────────────────────────────────────────────────────────────────
-- The argument used to be an age measured from the window start, defaulting to a
-- day so that no live fixed window was swept. Every row now carries its own
-- expiry, so the default is "anything already expired"; the argument remains as
-- a grace period for anyone who wants to keep recent history for inspection.
drop function if exists public.prune_rate_limits(interval);

create function public.prune_rate_limits(p_older_than interval default interval '0')
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted bigint;
begin
  delete from public.rate_limits where expires_at < now() - p_older_than;
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke execute on function public.prune_rate_limits(interval) from public, anon, authenticated;
grant execute on function public.prune_rate_limits(interval) to service_role;

-- clear_rate_limits() (0026) deletes by bucket and is unaffected by the column
-- rename; it is exercised in supabase/tests/rate_limit.test.sql.
