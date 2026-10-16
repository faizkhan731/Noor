-- ─────────────────────────────────────────────────────────────────────────────
-- Display names for the people you have a booking with.
--
-- `profiles` has exactly one read policy, `profiles_select_self`
-- (`id = auth.uid() or is_staff()`). That is correct and stays: the table holds
-- `phone`, `date_of_birth`, `gender` and `suspended_reason`, so a row-level read
-- granted to "anyone I share a booking with" would hand a scholar the seeker's
-- phone number the moment an enquiry arrived — before acceptance, which is
-- precisely what PRD TS-1 forbids. The gate would still be drawn in the UI while
-- the data had already left the database.
--
-- The consequence of that correct policy was that neither party could read the
-- other's row at all, so the enquiry list rendered "Scholar" and "Someone" for
-- everybody. Both parties are entitled to know who they are talking to; they are
-- not entitled to the rest of the row.
--
-- So this follows the same shape as `search_scholars()` and
-- `scholar_public_profile()`: a `security definer` function whose **return type
-- cannot express a phone number or an email address**. Widening the policy would
-- have been two lines and a data leak; this cannot leak a column it does not
-- return.
--
-- Scoped to the caller: it reads `auth.uid()` itself rather than taking a user id
-- argument, so there is no parameter to tamper with and no way to ask about
-- someone else's relationships.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.booking_counterparty_names()
returns table (user_id uuid, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id,
         coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(p.full_name), ''))
    from public.profiles p
   where p.deleted_at is null
     and p.id in (
       -- The other party, in both directions. `bookings.scholar_id` references
       -- scholars(id), which is itself profiles(id), so both sides are profile
       -- ids and neither needs a further hop.
       select b.scholar_id from public.bookings b where b.seeker_id = auth.uid()
       union
       select b.seeker_id  from public.bookings b where b.scholar_id = auth.uid()
     );
$$;

comment on function public.booking_counterparty_names() is
  'Display names of the other party on the caller''s bookings. SECURITY DEFINER '
  'so it can read profiles, which is self-read only; the return type deliberately '
  'cannot carry phone, email or date of birth. See migration 0029 and PRD TS-1.';

-- Least privilege: signed-in callers only. `anon` must never reach this — it
-- would turn "am I party to a booking" into an oracle for the unauthenticated.
revoke execute on function public.booking_counterparty_names() from public, anon;
grant execute on function public.booking_counterparty_names() to authenticated;
