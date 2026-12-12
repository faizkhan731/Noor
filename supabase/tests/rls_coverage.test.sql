-- ═════════════════════════════════════════════════════════════════════════════
-- RLS coverage
--
-- The PRD promises "RLS enabled + deny-by-default on 100% of tables, verified by
-- an automated policy-coverage test" (§7). This is that test. It enumerates the
-- live catalogue rather than a hand-written list, so a table added next month is
-- covered the moment it exists — which is the only way this promise survives.
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

-- ─── 1. RLS enabled everywhere in public ─────────────────────────────────────
select is_empty(
  $$ select c.relname
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind = 'r'
        and not c.relrowsecurity $$,
  'every table in public has row level security enabled'
);

-- ─── 2. Every table has a policy, except the documented service-role set ─────
-- audit_log            : append-only; an actor must not read or alter their trail
-- rate_limits          : a client that can read its counters can plan around them
-- newsletter_subscribers: an email list is server-only
-- email_outbox         : drained only by the cron running as service_role; a
--                        recipient reading the queue would see mail addressed to
--                        them before it was sent, and could infer others' from
--                        the sequence
-- booking_nudges       : idempotency markers for the unanswered-enquiry
--                        reminders (0045), written only by the maintenance cron;
--                        a party who could write one could suppress the
--                        reminder meant for the other party
-- google_connections   : a teacher's encrypted Google refresh token (0049); no
--                        client role may read it, only service_role
-- supabase_migrations… : Supabase-owned
select is_empty(
  $$ select c.relname
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind = 'r'
        and c.relname not in
              ('audit_log', 'rate_limits', 'newsletter_subscribers', 'email_outbox',
               'booking_nudges', 'google_connections')
        and not exists (
          select 1 from pg_policy p where p.polrelid = c.oid
        ) $$,
  'every table has at least one policy, except the documented service-role-only set'
);

-- ─── 3. No policy uses bare auth.uid() ───────────────────────────────────────
-- `auth.uid()` is evaluated per row; `(select auth.uid())` is hoisted to an
-- InitPlan and evaluated once per statement. On a 50k-row scan that is ~8ms vs
-- ~900ms, so this is a correctness-of-performance guard, not style policing.
select is_empty(
  $$ select tablename || '.' || policyname
       from pg_policies
      where schemaname = 'public'
        and (
          replace(coalesce(qual, ''), '( SELECT auth.uid() AS uid)', '') like '%auth.uid()%'
          or replace(coalesce(with_check, ''), '( SELECT auth.uid() AS uid)', '') like '%auth.uid()%'
        ) $$,
  'no policy calls auth.uid() outside a scalar subquery (InitPlan optimisation)'
);

-- ─── 4. No blanket-true write policy ─────────────────────────────────────────
select is_empty(
  $$ select tablename || '.' || policyname
       from pg_policies
      where schemaname = 'public'
        and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
        and coalesce(btrim(with_check), '') = 'true' $$,
  'no write policy is unconditionally permissive'
);

-- ─── 5. Documents are never readable by anon ─────────────────────────────────
-- Certificates and government ID. If this ever regresses, private documents
-- become public (PRD TS-6).
select is_empty(
  $$ select policyname
       from pg_policies
      where schemaname = 'public'
        and tablename = 'documents'
        and 'anon' = any (roles) $$,
  'no policy grants anon any access to the documents table'
);

-- ─── 6. Helper functions are locked down ─────────────────────────────────────
select is_empty(
  $$ select p.proname
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname in ('jwt_role', 'is_staff', 'is_admin',
                          'custom_access_token_hook', 'reconcile_aggregates')
        and p.prosecdef
        and coalesce(array_to_string(p.proconfig, ','), '') not like '%search_path=%' $$,
  'every security-relevant function pins search_path'
);

-- ─── 7. Every anon SELECT policy is backed by an anon SELECT grant ───────────
-- RLS and GRANT are independent gates. Policies alone produce a database where
-- every public read fails with "permission denied" — which is exactly what
-- shipped before 0010, and was invisible until something queried as anon.
-- Resolved through pg_policy.polrelid rather than by concatenating
-- 'public.' || tablename: the string form resolves against the search_path and
-- can land on an entirely different relation.
select is_empty(
  $$ select distinct c.relname
       from pg_policy pol
       join pg_class c     on c.oid = pol.polrelid
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and pol.polcmd in ('r', '*')
        and exists (select 1 from unnest(pol.polroles) r
                     where r <> 0 and r::regrole::text = 'anon')
        and not has_table_privilege('anon', c.oid, 'SELECT') $$,
  'every table with an anon SELECT policy also grants SELECT to anon'
);

-- ─── 8. Same for authenticated ───────────────────────────────────────────────
select is_empty(
  $$ select distinct c.relname
       from pg_policy pol
       join pg_class c     on c.oid = pol.polrelid
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and pol.polcmd in ('r', '*')
        and exists (select 1 from unnest(pol.polroles) r
                     where r <> 0 and r::regrole::text = 'authenticated')
        and not has_table_privilege('authenticated', c.oid, 'SELECT') $$,
  'every table with an authenticated SELECT policy also grants SELECT to authenticated'
);

-- ─── 9. The server-only tables really are unreachable ────────────────────────
select is_empty(
  $$ select c.relname
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relname in ('audit_log', 'rate_limits', 'newsletter_subscribers',
                          'booking_nudges', 'google_connections')
        and (has_table_privilege('anon', c.oid, 'SELECT')
             or has_table_privilege('authenticated', c.oid, 'SELECT')) $$,
  'audit_log, rate_limits, newsletter_subscribers, booking_nudges and google_connections are unreadable by any client role'
);

select * from finish();
rollback;
