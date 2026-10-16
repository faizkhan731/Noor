-- ═════════════════════════════════════════════════════════════════════════════
-- 0034 · A scholar can see the title of the request they replied to
--
-- THE BUG THIS FIXES
--
-- `getMyApplications()` embedded `requests(title)` from `request_applications`.
-- `requests` is owner-read-only under RLS (0032) — correctly, because the row
-- carries `seeker_id` — so for a scholar the embed silently resolved to `null`
-- and every row on `/dashboard/applications` rendered the fallback title,
-- "Request". Not an error, not an empty list: a page full of identical rows with
-- no way to tell which was which.
--
-- This is the same shape as the `profiles` embed failure documented above
-- `SELECT` in `features/booking/queries.ts`, and it has the same fix. Widening
-- the policy — "any scholar who applied may read the request" — would be two
-- lines and would hand out `seeker_id`, which is all anyone needs to correlate
-- one family's requests across the whole board.
--
-- So: a `security definer` function scoped to the caller's own applications,
-- whose return type carries the four fields the list needs and cannot express a
-- seeker id, a phone number or an address.
-- ═════════════════════════════════════════════════════════════════════════════

create or replace function public.my_application_requests()
returns table (
  application_id uuid,
  request_id     uuid,
  title          text,
  reference      text,
  status         public.request_status
)
language sql
stable
security definer
set search_path = ''
as $$
  select ra.id, r.id, r.title, r.reference, r.status
    from public.request_applications ra
    join public.requests r on r.id = ra.request_id
   -- Scoped to the caller, and reading auth.uid() itself rather than taking a
   -- user id argument: there is no parameter to tamper with and no way to ask
   -- about someone else's applications.
   where ra.scholar_id = auth.uid();
$$;

comment on function public.my_application_requests() is
  'Titles of the requests the calling scholar has applied to. SECURITY DEFINER '
  'because `requests` is owner-read-only; the return type deliberately cannot '
  'carry seeker_id, phone, email or address. See migration 0034 and PRD TS-1.';

-- Signed-in callers only. `anon` reaching this would learn nothing (auth.uid()
-- is null, so it returns no rows) but there is no reason to offer it the call.
revoke execute on function public.my_application_requests() from public, anon;
grant execute on function public.my_application_requests() to authenticated;
