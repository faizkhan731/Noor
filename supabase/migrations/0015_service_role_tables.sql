-- ═════════════════════════════════════════════════════════════════════════════
-- 0015 · service_role table access
--
-- THE BUG THIS FIXES
--
-- Migration 0010 granted least privilege per table to `anon` and
-- `authenticated`, and deliberately skipped `ALTER DEFAULT PRIVILEGES` so a new
-- table would be unreachable until someone thought about it. That reasoning was
-- right for client roles and wrong for `service_role`, which was left with **no
-- grants on any table**.
--
-- Every admin-client write therefore failed with "permission denied": granting a
-- scholar role, marking onboarding complete, writing the audit log, recording a
-- rate-limit counter. It surfaced as `selectRole` silently refusing to promote
-- anyone — the account stayed a seeker with no visible error beyond a generic
-- "could not save".
--
-- WHY FULL ACCESS IS CORRECT HERE
--
-- Least privilege for `service_role` buys almost nothing: it bypasses RLS by
-- design, it is only ever used server-side behind `import 'server-only'`, and
-- the security boundary that matters is that the key never reaches a browser.
-- Withholding table grants from it does not contain a leaked key — it only
-- produces failures like this one. `anon` and `authenticated` keep their
-- explicit, narrow grants, which is where least privilege actually protects
-- something.
-- ═════════════════════════════════════════════════════════════════════════════

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant all privileges on all functions in schema public to service_role;

-- Unlike the client roles, service_role DOES get default privileges: a new
-- table must not silently break a server action the way this one did.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant all on functions to service_role;
