-- ═════════════════════════════════════════════════════════════════════════════
-- service_role can execute every function the server calls
--
-- Regression cover for a bug that was severe and completely silent: revoking
-- EXECUTE from PUBLIC also revoked it from service_role, which had no grant of
-- its own. The rate limiter fails closed, so the symptom was
-- "Too many attempts" on a first-ever request with an empty counters table —
-- the safety property disguising its own cause.
--
-- This test enumerates the catalogue rather than a hand-written list, so a
-- function added next month with the same REVOKE pattern fails here.
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

-- ─── 0. service_role can write to every table ────────────────────────────────
-- The table-level version of the same bug: 0010 granted least privilege to anon
-- and authenticated and left service_role with nothing, so every admin-client
-- write failed with "permission denied".
select is_empty(
  $$ select c.relname
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind = 'r'
        and not (has_table_privilege('service_role', c.oid, 'SELECT')
                 and has_table_privilege('service_role', c.oid, 'INSERT')
                 and has_table_privilege('service_role', c.oid, 'UPDATE')) $$,
  'service_role can read and write every table in public'
);

-- Granting service_role back must not have widened the client roles.
select is_empty(
  $$ select c.relname
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind = 'r'
        and c.relname in ('audit_log', 'rate_limits', 'newsletter_subscribers')
        and (has_table_privilege('anon', c.oid, 'SELECT')
             or has_table_privilege('authenticated', c.oid, 'SELECT')) $$,
  'server-only tables remain unreadable by anon and authenticated'
);

-- ─── 1. Nothing the server calls is unreachable to it ────────────────────────
select is_empty(
  $$ select p.proname
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.prokind = 'f'
        and p.proname in (
          'check_rate_limit', 'prune_rate_limits', 'reconcile_aggregates',
          'compute_completion_score', 'generate_scholar_slug',
          'search_scholars', 'scholar_public_profile'
        )
        and not has_function_privilege('service_role', p.oid, 'EXECUTE') $$,
  'service_role can execute every server-side function'
);

-- ─── 2. Locking down from PUBLIC did not also lock out the server ────────────
-- Any function in public that anon CANNOT execute is, by definition, one we
-- locked down — and every one of those must still be callable by service_role.
select is_empty(
  $$ select p.proname
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.prokind = 'f'
        and p.proname <> 'custom_access_token_hook'   -- GoTrue's, not ours
        and not has_function_privilege('anon', p.oid, 'EXECUTE')
        and not has_function_privilege('service_role', p.oid, 'EXECUTE') $$,
  'no function is locked away from both anon and service_role'
);

-- ─── 3. The limiter still refuses anonymous callers ──────────────────────────
-- Granting service_role back must not have re-opened it to clients.
select is_empty(
  $$ select 1
      where has_function_privilege('anon', 'public.check_rate_limit(text,text,int,int)', 'EXECUTE')
         or has_function_privilege('authenticated', 'public.check_rate_limit(text,text,int,int)', 'EXECUTE') $$,
  'the rate limiter remains uncallable by anon and authenticated'
);

select * from finish();
rollback;
