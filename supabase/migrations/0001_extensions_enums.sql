-- ═════════════════════════════════════════════════════════════════════════════
-- 0001 · Extensions and enums
-- Source of truth: docs/04-data-model.md §1
-- ═════════════════════════════════════════════════════════════════════════════

create extension if not exists pg_trgm with schema extensions;    -- fuzzy name matching
create extension if not exists unaccent with schema extensions;
create extension if not exists postgis with schema extensions;    -- radius search

-- ─── Authorisation roles ─────────────────────────────────────────────────────
-- These govern ACCESS. Religious titles (hafiz, mufti, …) are credentials and
-- live in a separate enum — conflating the two is how a directory accidentally
-- grants a Mufti admin-shaped powers (docs/04 §0.3).
create type public.app_role as enum ('seeker', 'scholar', 'moderator', 'admin');

-- ─── Religious titles ────────────────────────────────────────────────────────
-- Many-to-many with scholars, never a single column: a man is routinely
-- Hafiz *and* Qari *and* Imam (docs/04 §0.2).
create type public.scholar_title as enum (
  'hafiz', 'qari', 'alim', 'maulana', 'mufti', 'imam', 'teacher'
);

create type public.gender_t         as enum ('male', 'female');
create type public.teaches_gender_t as enum ('male', 'female', 'both');
create type public.teaching_mode    as enum ('online', 'offline', 'both');
create type public.listing_status   as enum ('draft', 'listed', 'unlisted', 'suspended');

-- Declaration order is significant: enum comparison operators follow it, and
-- `verification_level >= 'document_verified'` is used by the search RPC.
create type public.verification_level as enum (
  'unverified', 'email_verified', 'id_verified', 'document_verified', 'institution_endorsed'
);

create type public.verification_status as enum (
  'pending', 'info_requested', 'approved', 'rejected', 'withdrawn'
);

create type public.document_type as enum (
  'hifz_certificate', 'alim_certificate', 'ifta_certificate', 'qirat_certificate',
  'degree', 'govt_id', 'experience_letter', 'other'
);

-- `no_show` is deliberately distinct from `cancelled`: they mean different
-- things about a person and must never be averaged together (docs/03 UF-3).
create type public.booking_status as enum (
  'pending', 'accepted', 'declined', 'confirmed', 'in_progress',
  'completed', 'cancelled', 'no_show', 'expired'
);

create type public.rate_period       as enum ('hour', 'session', 'day', 'month', 'event');
create type public.proficiency       as enum ('basic', 'conversational', 'fluent', 'native');
create type public.notification_kind as enum (
  'booking_request', 'booking_update', 'message', 'review', 'verification', 'system'
);
create type public.report_status as enum ('open', 'actioned', 'dismissed', 'escalated');
