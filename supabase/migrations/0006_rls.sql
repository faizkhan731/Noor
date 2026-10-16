-- ═════════════════════════════════════════════════════════════════════════════
-- 0006 · Row Level Security
-- Source of truth: docs/04-data-model.md §9
--
-- Two rules run through every policy below:
--
--   1. `(select auth.uid())` — never bare `auth.uid()`. The subquery form is
--      hoisted to an InitPlan and evaluated once per statement instead of once
--      per row. On a 50k-row scan that is the difference between ~8ms and
--      ~900ms. Enforced by supabase/tests/rls_coverage.sql.
--
--   2. Deny by default. RLS is enabled on every table in `public`; tables with
--      no policy are reachable only by the service role, which is deliberate
--      and enumerated in SERVICE_ROLE_ONLY in the coverage test.
-- ═════════════════════════════════════════════════════════════════════════════

alter table public.profiles                      enable row level security;
alter table public.user_roles                    enable row level security;
alter table public.countries                     enable row level security;
alter table public.states                        enable row level security;
alter table public.cities                        enable row level security;
alter table public.languages                     enable row level security;
alter table public.services                      enable row level security;
alter table public.institutions                  enable row level security;
alter table public.scholars                      enable row level security;
alter table public.scholar_titles                enable row level security;
alter table public.scholar_languages             enable row level security;
alter table public.scholar_services              enable row level security;
alter table public.scholar_institutions          enable row level security;
alter table public.scholar_specializations       enable row level security;
alter table public.documents                     enable row level security;
alter table public.verification_requests         enable row level security;
alter table public.verification_request_documents enable row level security;
alter table public.availability_rules            enable row level security;
alter table public.availability_exceptions       enable row level security;
alter table public.bookings                      enable row level security;
alter table public.booking_events                enable row level security;
alter table public.reviews                       enable row level security;
alter table public.conversations                 enable row level security;
alter table public.conversation_participants     enable row level security;
alter table public.messages                      enable row level security;
alter table public.notifications                 enable row level security;
alter table public.bookmarks                     enable row level security;
alter table public.saved_searches                enable row level security;
alter table public.reports                       enable row level security;
alter table public.testimonials                  enable row level security;
alter table public.audit_log                     enable row level security;
alter table public.rate_limits                   enable row level security;
alter table public.newsletter_subscribers        enable row level security;

-- ─── Reference data: world-readable, service-role-writable ───────────────────
-- No write policy exists, so no client can write. That is the point.
create policy ref_read_countries on public.countries
  for select to anon, authenticated using (is_active);
create policy ref_read_states on public.states
  for select to anon, authenticated using (is_active);
create policy ref_read_cities on public.cities
  for select to anon, authenticated using (is_active);
create policy ref_read_languages on public.languages
  for select to anon, authenticated using (true);
create policy ref_read_services on public.services
  for select to anon, authenticated using (is_active);
create policy ref_read_institutions on public.institutions
  for select to anon, authenticated using (true);

-- ─── Profiles ────────────────────────────────────────────────────────────────
-- Public read is deliberately NOT granted. Public scholar data is exposed only
-- through search_scholars() / scholar_public_profile(), whose column lists
-- physically cannot include phone or email (PRD TS-1).
create policy profiles_select_self on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.is_staff());

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy profiles_staff_update on public.profiles
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- ─── Roles ───────────────────────────────────────────────────────────────────
-- Read your own; only an admin may grant. Privilege escalation is impossible
-- from a client regardless of what the action layer does.
create policy user_roles_read_self on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_staff());

create policy user_roles_admin_write on public.user_roles
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ─── Scholars ────────────────────────────────────────────────────────────────
create policy scholars_public_read on public.scholars
  for select to anon, authenticated
  using (status = 'listed' or id = (select auth.uid()) or public.is_staff());

create policy scholars_owner_insert on public.scholars
  for insert to authenticated
  with check (id = (select auth.uid()));

create policy scholars_owner_update on public.scholars
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy scholars_staff_update on public.scholars
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- ─── Scholar child tables ────────────────────────────────────────────────────
-- Readable when the parent profile is listed; writable only by its owner.
-- `scholars.id` IS the user id, so ownership is a direct comparison.
create policy scholar_titles_read on public.scholar_titles
  for select to anon, authenticated
  using (exists (
    select 1 from public.scholars s
     where s.id = scholar_titles.scholar_id
       and (s.status = 'listed' or s.id = (select auth.uid()) or public.is_staff())
  ));
create policy scholar_titles_owner_write on public.scholar_titles
  for all to authenticated
  using (scholar_id = (select auth.uid()))
  with check (scholar_id = (select auth.uid()));

create policy scholar_languages_read on public.scholar_languages
  for select to anon, authenticated
  using (exists (
    select 1 from public.scholars s
     where s.id = scholar_languages.scholar_id
       and (s.status = 'listed' or s.id = (select auth.uid()) or public.is_staff())
  ));
create policy scholar_languages_owner_write on public.scholar_languages
  for all to authenticated
  using (scholar_id = (select auth.uid()))
  with check (scholar_id = (select auth.uid()));

create policy scholar_services_read on public.scholar_services
  for select to anon, authenticated
  using (exists (
    select 1 from public.scholars s
     where s.id = scholar_services.scholar_id
       and (s.status = 'listed' or s.id = (select auth.uid()) or public.is_staff())
  ));
create policy scholar_services_owner_write on public.scholar_services
  for all to authenticated
  using (scholar_id = (select auth.uid()))
  with check (scholar_id = (select auth.uid()));

create policy scholar_institutions_read on public.scholar_institutions
  for select to anon, authenticated
  using (exists (
    select 1 from public.scholars s
     where s.id = scholar_institutions.scholar_id
       and (s.status = 'listed' or s.id = (select auth.uid()) or public.is_staff())
  ));
create policy scholar_institutions_owner_write on public.scholar_institutions
  for all to authenticated
  using (scholar_id = (select auth.uid()))
  with check (scholar_id = (select auth.uid()));

create policy scholar_specializations_read on public.scholar_specializations
  for select to anon, authenticated
  using (exists (
    select 1 from public.scholars s
     where s.id = scholar_specializations.scholar_id
       and (s.status = 'listed' or s.id = (select auth.uid()) or public.is_staff())
  ));
create policy scholar_specializations_owner_write on public.scholar_specializations
  for all to authenticated
  using (scholar_id = (select auth.uid()))
  with check (scholar_id = (select auth.uid()));

create policy availability_rules_read on public.availability_rules
  for select to anon, authenticated
  using (exists (
    select 1 from public.scholars s
     where s.id = availability_rules.scholar_id
       and (s.status = 'listed' or s.id = (select auth.uid()) or public.is_staff())
  ));
create policy availability_rules_owner_write on public.availability_rules
  for all to authenticated
  using (scholar_id = (select auth.uid()))
  with check (scholar_id = (select auth.uid()));

-- Exceptions are NOT public: "away 3–17 March" tells a stranger the house is
-- empty. Only the scholar and staff see them; the public sees only the
-- resolved availability for a requested window.
create policy availability_exceptions_owner on public.availability_exceptions
  for all to authenticated
  using (scholar_id = (select auth.uid()) or public.is_staff())
  with check (scholar_id = (select auth.uid()));

-- ─── Documents and verification ──────────────────────────────────────────────
-- Owner and staff only. Never anon, under any condition (PRD TS-6).
create policy documents_owner_all on public.documents
  for all to authenticated
  using (owner_id = (select auth.uid()) or public.is_staff())
  with check (owner_id = (select auth.uid()));

create policy verification_requests_owner_read on public.verification_requests
  for select to authenticated
  using (scholar_id = (select auth.uid()) or public.is_staff());

create policy verification_requests_owner_insert on public.verification_requests
  for insert to authenticated
  with check (scholar_id = (select auth.uid()));

-- A scholar may withdraw; only staff may decide. Splitting these means a
-- scholar cannot self-approve even if the action layer is bypassed entirely.
create policy verification_requests_owner_withdraw on public.verification_requests
  for update to authenticated
  using (scholar_id = (select auth.uid()) and status in ('pending', 'info_requested'))
  with check (scholar_id = (select auth.uid()) and status = 'withdrawn');

create policy verification_requests_staff_decide on public.verification_requests
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

create policy verification_docs_read on public.verification_request_documents
  for select to authenticated
  using (exists (
    select 1 from public.verification_requests r
     where r.id = verification_request_documents.request_id
       and (r.scholar_id = (select auth.uid()) or public.is_staff())
  ));
create policy verification_docs_owner_write on public.verification_request_documents
  for all to authenticated
  using (exists (
    select 1 from public.verification_requests r
     where r.id = verification_request_documents.request_id
       and r.scholar_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.verification_requests r
     where r.id = verification_request_documents.request_id
       and r.scholar_id = (select auth.uid())
  ));

-- ─── Bookings ────────────────────────────────────────────────────────────────
create policy bookings_party_read on public.bookings
  for select to authenticated
  using (
    seeker_id = (select auth.uid())
    or scholar_id = (select auth.uid())
    or public.is_staff()
  );

create policy bookings_seeker_insert on public.bookings
  for insert to authenticated
  with check (seeker_id = (select auth.uid()));

create policy bookings_party_update on public.bookings
  for update to authenticated
  using (
    seeker_id = (select auth.uid())
    or scholar_id = (select auth.uid())
    or public.is_staff()
  )
  with check (
    seeker_id = (select auth.uid())
    or scholar_id = (select auth.uid())
    or public.is_staff()
  );

create policy booking_events_party_read on public.booking_events
  for select to authenticated
  using (exists (
    select 1 from public.bookings b
     where b.id = booking_events.booking_id
       and (b.seeker_id = (select auth.uid()) or b.scholar_id = (select auth.uid())
            or public.is_staff())
  ));

-- ─── Reviews ─────────────────────────────────────────────────────────────────
create policy reviews_public_read on public.reviews
  for select to anon, authenticated
  using (not is_hidden or public.is_staff() or author_id = (select auth.uid()));

-- The integrity rule, in the database. The UI is not the security boundary:
-- a forged POST must fail here.
create policy reviews_insert_completed_booking on public.reviews
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.bookings b
       where b.id = reviews.booking_id
         and b.seeker_id = (select auth.uid())
         and b.scholar_id = reviews.scholar_id
         and b.status = 'completed'
    )
  );

create policy reviews_author_update on public.reviews
  for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

-- The scholar may reply, and only reply — the USING clause restricts which rows,
-- and the action layer restricts which column. Ratings stay the author's.
create policy reviews_scholar_reply on public.reviews
  for update to authenticated
  using (scholar_id = (select auth.uid()))
  with check (scholar_id = (select auth.uid()));

create policy reviews_staff_moderate on public.reviews
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- ─── Messaging ───────────────────────────────────────────────────────────────
create policy conversations_participant_read on public.conversations
  for select to authenticated
  using (exists (
    select 1 from public.conversation_participants p
     where p.conversation_id = conversations.id
       and p.user_id = (select auth.uid())
  ) or public.is_staff());

create policy conversation_participants_self_read on public.conversation_participants
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_staff());

create policy conversation_participants_self_update on public.conversation_participants
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy messages_participant_read on public.messages
  for select to authenticated
  using (exists (
    select 1 from public.conversation_participants p
     where p.conversation_id = messages.conversation_id
       and p.user_id = (select auth.uid())
  ) or public.is_staff());

create policy messages_participant_insert on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.conversation_participants p
       where p.conversation_id = messages.conversation_id
         and p.user_id = (select auth.uid())
    )
  );

-- ─── Personal collections ────────────────────────────────────────────────────
create policy notifications_own on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_own_update on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy bookmarks_own on public.bookmarks
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy saved_searches_own on public.saved_searches
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ─── Reports ─────────────────────────────────────────────────────────────────
-- Safeguarding reports are partitioned away from general moderation: a
-- `moderator` cannot see them at all, only an `admin` can (docs/03 UF-7).
create policy reports_read on public.reports
  for select to authenticated
  using (
    (public.is_staff() and not is_safeguarding)
    or public.is_admin()
    or reporter_id = (select auth.uid())
  );

create policy reports_insert on public.reports
  for insert to authenticated
  with check (reporter_id = (select auth.uid()));

create policy reports_staff_update on public.reports
  for update to authenticated
  using ((public.is_staff() and not is_safeguarding) or public.is_admin())
  with check ((public.is_staff() and not is_safeguarding) or public.is_admin());

-- ─── Testimonials ────────────────────────────────────────────────────────────
create policy testimonials_public_read on public.testimonials
  for select to anon, authenticated
  using (is_published or public.is_staff());

create policy testimonials_admin_write on public.testimonials
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ─── Service-role only (no client policy, by design) ─────────────────────────
-- audit_log            — append-only from SECURITY DEFINER functions; an actor
--                        must never be able to read or alter their own trail.
-- rate_limits          — a client that can read its own counters can plan around them.
-- newsletter_subscribers — email list; readable by nobody but the server.
--
-- These are listed in SERVICE_ROLE_ONLY in supabase/tests/rls_coverage.sql so
-- the coverage test treats a missing policy here as intentional, and anywhere
-- else as a failure.
