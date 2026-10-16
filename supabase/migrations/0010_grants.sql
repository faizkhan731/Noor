-- ═════════════════════════════════════════════════════════════════════════════
-- 0010 · Privileges
--
-- RLS and GRANT are two independent gates and BOTH are required:
--
--   GRANT decides whether a role may touch the table at all.
--   RLS   decides which rows it then sees.
--
-- Writing the policies without the grants — which is what 0006 did on its own —
-- produces a database where every public read fails with "permission denied",
-- and the mistake is invisible until something actually queries as `anon`.
-- supabase/tests/rls_coverage.test.sql now asserts the two stay in step.
--
-- Grants here are least-privilege per table rather than a blanket
-- `GRANT ALL ON ALL TABLES`: a blanket grant would silently extend to every
-- table added later, including ones that must stay server-only.
-- ═════════════════════════════════════════════════════════════════════════════

grant usage on schema public to anon, authenticated;

-- ─── Reference data: read-only to everyone ───────────────────────────────────
grant select on table
  public.countries,
  public.states,
  public.cities,
  public.languages,
  public.services,
  public.institutions
to anon, authenticated;

-- ─── Public scholar surface: readable by anon, writable by its owner ─────────
grant select on table
  public.scholars,
  public.scholar_titles,
  public.scholar_languages,
  public.scholar_services,
  public.scholar_institutions,
  public.scholar_specializations,
  public.availability_rules,
  public.reviews,
  public.testimonials
to anon, authenticated;

grant insert, update, delete on table
  public.scholars,
  public.scholar_titles,
  public.scholar_languages,
  public.scholar_services,
  public.scholar_institutions,
  public.scholar_specializations,
  public.availability_rules,
  public.availability_exceptions,
  public.testimonials
to authenticated;

grant select on table public.availability_exceptions to authenticated;

-- ─── Private to the signed-in user ───────────────────────────────────────────
grant select, update on table public.profiles to authenticated;
grant select on table public.user_roles to authenticated;
grant insert, update, delete on table public.user_roles to authenticated;  -- policy: admin only

grant select, insert, update, delete on table
  public.documents,
  public.verification_request_documents,
  public.bookmarks,
  public.saved_searches
to authenticated;

grant select, insert, update on table
  public.verification_requests,
  public.bookings,
  public.reviews,
  public.reports
to authenticated;

grant select on table public.booking_events to authenticated;

grant select on table public.conversations to authenticated;
grant select, update on table public.conversation_participants to authenticated;
grant select, insert on table public.messages to authenticated;
grant select, update on table public.notifications to authenticated;

-- Sequences backing the bigserial keys the above roles may insert into.
grant usage on sequence public.messages_id_seq to authenticated;

-- ─── Deliberately NOT granted to any client role ─────────────────────────────
--   audit_log              — append-only, written by SECURITY DEFINER functions
--   rate_limits            — readable counters are plannable counters
--   newsletter_subscribers — an email list is server-only
--   booking_events INSERT  — written only by the trigger

-- ─── Function execution ──────────────────────────────────────────────────────
-- Policy expressions are evaluated as the querying role, so a role that is
-- subject to a policy calling is_staff() must be able to execute it — including
-- anon, because scholars_public_read references it.
grant execute on function public.jwt_role()  to anon, authenticated;
grant execute on function public.is_staff()  to anon, authenticated;
grant execute on function public.is_admin()  to anon, authenticated;

revoke execute on function public.compute_completion_score(uuid) from public, anon;
grant execute on function public.compute_completion_score(uuid) to authenticated;

-- ─── Future tables ───────────────────────────────────────────────────────────
-- Deliberately no ALTER DEFAULT PRIVILEGES. A new table should be unreadable
-- until someone grants it explicitly and thinks about who should see it; the
-- coverage test turns "I forgot" into a failing build rather than a leak.
