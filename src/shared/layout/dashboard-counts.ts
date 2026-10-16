import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { Role } from '@/lib/auth/redirect';
import type { NavCounts } from './dashboard-sidebar';

/**
 * The badge numbers on the sidebar.
 *
 * `head: true` counts rather than selects: none of these needs a row, only a
 * number, and shipping the rows to count them client-side is how a sidebar ends up
 * being the slowest thing on the page.
 *
 * Every count degrades to zero rather than throwing. A sidebar is chrome — if
 * one number is unavailable the right outcome is a missing badge, not a
 * dashboard that will not render.
 *
 * The queries are written here rather than imported from the feature slices that
 * own the tables, because imports flow `features/` → `shared/` and never back. A
 * `shared/` module reaching into `features/moderation` would invert that.
 */
export async function getNavCounts(userId: string, role: Role): Promise<NavCounts> {
  const supabase = await createClient();
  const isStaff = role === 'moderator' || role === 'admin';

  const [notifications, messages, applications, requests, contact] = await Promise.all([
    supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('read_at', null),

    // Unread means: a conversation I am in, whose last message landed after I
    // last read it. Resolved in one pass over my participant rows rather than
    // per-conversation, because the inbox is a hot read.
    supabase
      .from('conversation_participants')
      .select('conversation_id, last_read_at, conversations(last_message_at)')
      .eq('user_id', userId),

    role === 'scholar'
      ? supabase
          .from('request_applications')
          .select('id', { count: 'exact', head: true })
          .eq('scholar_id', userId)
          .in('status', ['sent', 'shortlisted'])
      : Promise.resolve({ count: 0 }),

    role === 'seeker'
      ? supabase
          .from('requests')
          .select('id', { count: 'exact', head: true })
          .eq('seeker_id', userId)
          .eq('status', 'open')
      : Promise.resolve({ count: 0 }),

    // Staff only. RLS would return zero for anyone else anyway — and would hide
    // safeguarding rows from a moderator, which is why this number can differ
    // between two people looking at the same sidebar — but there is no reason to
    // spend the round trip for a seeker.
    isStaff
      ? supabase
          .from('contact_messages')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'open')
      : Promise.resolve({ count: 0 }),
  ]);

  const unreadMessages = (messages.data ?? []).filter((p) => {
    const last = p.conversations?.last_message_at;
    if (!last) return false;
    // Never read at all, but there is a message: unread.
    if (!p.last_read_at) return true;
    return new Date(last) > new Date(p.last_read_at);
  }).length;

  return {
    unreadNotifications: notifications.count ?? 0,
    unreadMessages,
    openApplications: applications.count ?? 0,
    openRequests: requests.count ?? 0,
    openContactMessages: contact.count ?? 0,
  };
}
