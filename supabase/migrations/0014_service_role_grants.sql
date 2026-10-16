-- ═════════════════════════════════════════════════════════════════════════════
-- 0014 · Restore service_role execution on server-side functions
--
-- THE BUG THIS FIXES
--
-- Functions are created with `EXECUTE` granted to `PUBLIC`. Earlier migrations
-- locked the server-only ones down with:
--
--     revoke execute on function … from public, anon, authenticated;
--
-- `service_role` holds no explicit grant of its own — it was relying on the
-- PUBLIC grant — so revoking from PUBLIC silently revoked it too.
--
-- The consequence was severe and completely silent. `rateLimiter.check()` fails
-- **closed** by design, so a permission error there does not surface as an
-- error: it surfaces as "Too many attempts. Please try again in about 15
-- minutes" on a first-ever request, with an empty rate_limits table. Every
-- rate-limited action — sign-in, bookings, messages, uploads, reports — was
-- permanently blocked, and the fail-closed design that makes the limiter safe
-- is exactly what disguised the cause.
--
-- The lesson, worth keeping: REVOKE ... FROM PUBLIC on a function that the
-- server must call requires an explicit GRANT to service_role in the same
-- migration. `supabase/tests/service_role_grants.test.sql` now asserts it.
-- ═════════════════════════════════════════════════════════════════════════════

grant execute on function public.check_rate_limit(text, text, int, int) to service_role;
grant execute on function public.prune_rate_limits(interval) to service_role;
grant execute on function public.reconcile_aggregates() to service_role;
grant execute on function public.compute_completion_score(uuid) to service_role;
grant execute on function public.generate_scholar_slug(text) to service_role;
grant execute on function public.search_scholars(
  text, int, int, int, public.scholar_title[], int[], int[], int, boolean,
  boolean, boolean, public.teaches_gender_t, text, text, bigint,
  public.rate_period, numeric, double precision, double precision, int,
  text, int, int
) to service_role;
grant execute on function public.scholar_public_profile(text) to service_role;
