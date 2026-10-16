-- ═════════════════════════════════════════════════════════════════════════════
-- 0026 · Clearing a rate limit
--
-- "I keep being told to try again later and I have not tried anything" is a real
-- support ticket, and until now the only answer was for somebody to open a psql
-- session against production and write a DELETE by hand. That is the kind of
-- operation that should be a named, audited function rather than an improvised
-- statement typed under pressure.
--
-- It is also what the E2E suite needs. `otp:email` allows three requests per
-- fifteen minutes per IP, and the suite signs in three accounts from one
-- address — so the very first retry would lock the whole run out. Tests that
-- cannot be re-run are not much use.
--
-- Deliberately **not** a way to disable rate limiting: it clears counters that
-- already exist and cannot raise a limit or exempt anyone.
-- ═════════════════════════════════════════════════════════════════════════════

create or replace function public.clear_rate_limits(p_bucket text default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  with removed as (
    delete from public.rate_limits
     where p_bucket is null or bucket = p_bucket
    returning 1
  )
  select count(*) into v_count from removed;

  -- Audited, because clearing a limit is exactly the action an attacker would
  -- want and the trail is the only thing that would show it.
  insert into public.audit_log (actor_id, action, subject_type, subject_id, after)
  values (
    (select auth.uid()),
    'rate_limit.cleared',
    'rate_limits',
    coalesce(p_bucket, 'all'),
    jsonb_build_object('rows_removed', v_count)
  );

  return v_count;
end;
$$;

revoke execute on function public.clear_rate_limits(text) from public, anon, authenticated;
grant execute on function public.clear_rate_limits(text) to service_role;

comment on function public.clear_rate_limits is
  'Clears existing rate-limit counters. Support operation and E2E precondition; cannot raise a limit or exempt an identifier. Audited.';
