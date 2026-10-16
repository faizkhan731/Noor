-- ═════════════════════════════════════════════════════════════════════════════
-- 0011 · Rate limiting
--
-- Postgres-backed rather than Redis (docs/05 D7): no extra vendor at launch, and
-- swapping in Upstash is one binding change behind the RateLimiter interface.
--
-- The counter increment must be atomic. Doing read-then-write from the
-- application would let two concurrent requests both observe count = limit - 1
-- and both proceed, which is exactly the case a limiter exists to stop. A single
-- INSERT … ON CONFLICT DO UPDATE … RETURNING is atomic under Postgres' row lock.
-- ═════════════════════════════════════════════════════════════════════════════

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
  -- Fixed window, aligned to epoch boundaries so every process agrees on where
  -- the window starts without coordinating.
  v_window_start timestamptz :=
    to_timestamp(floor(extract(epoch from clock_timestamp()) / p_window_sec) * p_window_sec);
  v_count int;
begin
  if p_limit <= 0 or p_window_sec <= 0 then
    raise exception 'check_rate_limit: limit and window must be positive';
  end if;

  insert into public.rate_limits (bucket, identifier, window_start, count)
  values (p_bucket, p_identifier, v_window_start, 1)
  on conflict (bucket, identifier, window_start)
  do update set count = public.rate_limits.count + 1
  returning public.rate_limits.count into v_count;

  return query
  select v_count <= p_limit,
         greatest(p_limit - v_count, 0),
         v_window_start + make_interval(secs => p_window_sec);
end;
$$;

-- Server-only. A client that can read or call this can plan around it.
revoke execute on function public.check_rate_limit(text, text, int, int)
  from public, anon, authenticated;

-- Called by /api/cron/prune-rate-limits. Expired windows are dead weight, and
-- pruning inline would add a write to every rate-limited request.
create or replace function public.prune_rate_limits(p_older_than interval default '1 day')
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted bigint;
begin
  delete from public.rate_limits where window_start < now() - p_older_than;
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke execute on function public.prune_rate_limits(interval)
  from public, anon, authenticated;
