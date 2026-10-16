-- ═════════════════════════════════════════════════════════════════════════════
-- 0018 · Realtime publication
--
-- Realtime broadcasts row changes to subscribers, and Supabase applies the same
-- RLS policies to that stream as to a normal read. So adding a table here is
-- safe *only* because its policies are already correct — there is no second
-- authorisation model, which is exactly why we did not build one (docs/08 §8).
--
-- Only two tables are published. `bookings`, `reviews` and the rest change
-- rarely enough that a refresh on navigation is fine, and every published table
-- is WAL traffic for every connected client.
-- ═════════════════════════════════════════════════════════════════════════════

do $$
begin
  -- messages: the conversation thread. RLS restricts it to participants.
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;

  -- notifications: the bell. RLS restricts it to the owning user.
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
