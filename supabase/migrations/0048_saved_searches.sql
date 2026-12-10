-- ═════════════════════════════════════════════════════════════════════════════
-- 0048 · Saved searches, and "notify me on new matches"
--
-- `saved_searches` has existed since 0005, with its owner-only policy (0006) and
-- its grants (0010), and nothing ever wrote to it: docs/10 §2 and docs/03 UF-1
-- promised a saved search and a "notify me" on an empty result, and neither was
-- built. The feature now exists (`features/search/saved-searches.ts`), and this
-- migration adds what the database has to own for it, because the action layer
-- is UX and this is the boundary:
--
--   * `query` is the search **as URL parameters** — `{"title": ["hafiz"],
--     "city": "lucknow"}` — normalised by the app so that equal searches are
--     equal JSON. It must be an object and it must be small: an unbounded jsonb
--     column a user can write to is a storage-exhaustion hole.
--   * One row per user per distinct search. Saving the same search twice is
--     success from the user's side (the action maps 23505), never a duplicate
--     alert.
--   * At most 25 per user, enforced here, under a per-user advisory lock so two
--     concurrent inserts cannot both see 24.
--   * `label` is the readable name shown on the dashboard and in the alert.
--
-- The alert job (`/api/cron/saved-searches`) reads every row with `notify` as
-- service_role, which already holds the grant. `last_notified_at` is its
-- watermark: a scholar is "new" for a saved search when they were published
-- after max(created_at, last_notified_at).
-- ═════════════════════════════════════════════════════════════════════════════

alter table public.saved_searches
  add constraint saved_searches_query_object
    check (jsonb_typeof(query) = 'object'),
  add constraint saved_searches_query_size
    check (octet_length(query::text) <= 2048),
  add constraint saved_searches_label_length
    check (label is null or char_length(btrim(label)) between 1 and 120);

create unique index saved_searches_user_query_key
  on public.saved_searches (user_id, query);

-- The alert job's scan: only the rows that asked to be notified.
create index saved_searches_notify_ix
  on public.saved_searches (created_at)
  where notify;

create or replace function public.enforce_saved_search_cap()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Serialise inserts for one user, so the count below cannot be raced.
  perform pg_advisory_xact_lock(hashtextextended('saved_searches:' || new.user_id::text, 0));

  if (select count(*) from public.saved_searches s where s.user_id = new.user_id) >= 25 then
    raise exception 'a user may keep at most 25 saved searches'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger saved_searches_cap
  before insert on public.saved_searches
  for each row execute function public.enforce_saved_search_cap();
