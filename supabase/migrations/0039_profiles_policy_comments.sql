-- ═════════════════════════════════════════════════════════════════════════════
-- 0039 · Say what `profiles_select_self` actually does
--
-- No DDL beyond comments, and it is not cosmetic.
--
-- Ten places in this repository described `profiles` as **self-read only**. The
-- policy has been `id = (select auth.uid()) or public.is_staff()` since 0006, so
-- every moderator and admin reads every column of every row — including `phone` and
-- `date_of_birth` — and the verification queue and the admin user list both depend
-- on that half. `AGENTS.md` records that the false description was believed until it
-- was measured, and it was believed partly because two `comment on` strings in this
-- schema assert it.
--
-- The reason to correct it rather than leave a harmless inaccuracy is the direction
-- the error points. "Self-read only" invites two wrong conclusions:
--
--   1. "The staff read path is missing, I should add one" — it is not missing, and
--      an added one would be a second policy nobody audits.
--   2. "Sharing a booking is like being yourself, so a relationship-scoped policy is
--      a small extension of what is already there" — it is the opposite. The row
--      carries `phone`, `date_of_birth` and `address_line`, so "anyone I share a
--      booking with" hands a scholar the seeker's phone number the moment an enquiry
--      lands, **before acceptance**, which is exactly what PRD TS-1 gates.
--
-- The rule, stated once, on the policy itself where somebody stands when they are
-- about to change it: when a party needs something about the other party, add a
-- `security definer` function whose **return type cannot express** the sensitive
-- column, as `booking_counterparty_names()` (0029) and
-- `application_counterparty_names()` (0034) do. A policy you widened is a leak; a
-- column you never returned cannot become one.
--
-- Amending the comments here rather than editing 0029 and 0030 in place: an applied
-- migration is a record of what ran, and `comment on` is the migration-native way to
-- change one. `db:reset` reaches the same end state either way.
-- ═════════════════════════════════════════════════════════════════════════════

comment on policy profiles_select_self on public.profiles is
  'Self PLUS staff: id = (select auth.uid()) or public.is_staff(). Staff read every '
  'column, including phone and date_of_birth — the verification queue and the admin '
  'user list depend on it. This is the ONLY select policy on the table and it gains '
  'no third path. In particular never add a relationship-scoped one ("anyone I share '
  'a booking with"): the row carries phone, date_of_birth and address_line, so that '
  'releases a seeker''s phone number to a scholar the moment an enquiry lands, before '
  'acceptance (PRD TS-1). When a party needs something about the other party, add a '
  'security definer function whose return type cannot express the sensitive column — '
  'booking_counterparty_names() (0029), application_counterparty_names() (0034). '
  'The "cannot express" rule covers phone, email, date of birth and address, and NOT '
  'gender or marital_status, which scholar_public_profile() publishes to anon on '
  'purpose (0030). See migration 0039 and AGENTS.md.';

comment on function public.booking_counterparty_names() is
  'Display names of the other party on the caller''s bookings. SECURITY DEFINER '
  'because profiles is readable only by its owner and by staff, and neither party to '
  'a booking is staff with respect to the other; the return type deliberately cannot '
  'carry phone, email or date of birth. See migrations 0029 and 0039, and PRD TS-1.';

comment on column public.profiles.marital_status is
  'Optional and self-declared. NULL means not stated, which the UI renders as '
  'nothing at all — not as "single". Published on listed scholar profiles via '
  'scholar_public_profile(); otherwise visible only to the owner and to staff, since '
  'that is the whole of profiles_select_self. See migrations 0030 and 0039.';
