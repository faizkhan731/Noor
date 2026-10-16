-- ═════════════════════════════════════════════════════════════════════════════
-- 0040 · Who is on the other end of each of my conversations
--
-- THE BUG THIS FIXES
--
-- The inbox (`/dashboard/messages`) and every thread header rendered the other
-- party as "Someone", on both rails and for both sides — while the enquiry
-- detail page, one click away, named them correctly.
--
-- The names were never the problem: `booking_counterparty_names()` (0029) and
-- `application_counterparty_names()` (0032) returned them. The problem was the
-- key. `getInbox()` learned *who* the other party was by embedding
-- `conversation_participants(user_id)` and taking the row that was not the
-- caller. `conversation_participants_self_read` (0006) is
-- `user_id = auth.uid() or is_staff()`, so the embed only ever contained the
-- caller's own row: there was no "other" to find, the name lookup was keyed by
-- `undefined`, and every thread fell back. No error, at any layer.
--
-- The same gap shows on `/dashboard/applications` for a scholar: the request's
-- seeker is reachable only through `requests.seeker_id`, and `requests` is
-- owner-read-only — deliberately, per 0034, which declined to hand a scholar
-- the seeker's id.
--
-- WHY NOT WIDEN A POLICY
--
-- Letting a participant read every participant row of their conversations would
-- need a self-referencing policy (recursion, so a helper function anyway) and
-- would publish the other party's `last_read_at` — read receipts — which is a
-- product decision nobody has made. And `profiles` gains no third read path,
-- ever (PRD TS-1; see 0029).
--
-- So: the pattern from 0029/0034. A `security definer` function scoped to the
-- caller, keyed by the conversation rather than by a user, whose return type
-- carries a conversation id and a display name and nothing else. It cannot
-- express a phone number, an email, a date of birth, an address — and, unlike
-- the two name functions before it, not even the other party's user id, so it
-- adds nothing to the 0034 position on `seeker_id`.
--
-- Revealing the name is no wider than what already ships: both parties are
-- conversation participants exactly when they are the two parties to a booking
-- or an application (`create_booking_conversation()` 0017,
-- `on_application_created()` 0032), and 0029/0032 already give each the other's
-- display name in those cases.
-- ═════════════════════════════════════════════════════════════════════════════

create or replace function public.conversation_counterparties()
returns table (conversation_id uuid, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select mine.conversation_id,
         coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(p.full_name), ''))
    from public.conversation_participants mine
    join public.conversation_participants other
      on other.conversation_id = mine.conversation_id
     and other.user_id <> mine.user_id
    join public.profiles p
      on p.id = other.user_id
     and p.deleted_at is null
   -- Scoped to the caller, reading auth.uid() itself rather than taking an
   -- argument: no parameter to tamper with, no way to ask about anyone else's
   -- conversations. Staff get only their own, like everyone else.
   where mine.user_id = auth.uid();
$$;

comment on function public.conversation_counterparties() is
  'Display name of the other participant in each of the caller''s conversations. '
  'SECURITY DEFINER because conversation_participants and profiles are self-read '
  'only; the return type deliberately cannot carry a user id, phone, email, date '
  'of birth or address. See migration 0040 and PRD TS-1.';

-- Signed-in callers only, as 0029 and 0034.
revoke execute on function public.conversation_counterparties() from public, anon;
grant execute on function public.conversation_counterparties() to authenticated;
