import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { Message } from './components/message-thread';

export type ConversationView = {
  id: string;
  bookingId: string | null;
  applicationId: string | null;
  messages: Message[];
};

const MESSAGE_SELECT = 'id, sender_id, body, redacted, created_at';

function mapMessages(
  rows: { id: number; sender_id: string; body: string; redacted: boolean; created_at: string }[],
): Message[] {
  return rows.map((m) => ({
    id: m.id,
    senderId: m.sender_id,
    body: m.body,
    redacted: m.redacted,
    createdAt: m.created_at,
  }));
}

async function messagesFor(
  supabase: Awaited<ReturnType<typeof createClient>>,
  conversationId: string,
): Promise<Message[]> {
  const { data } = await supabase
    .from('messages')
    .select(MESSAGE_SELECT)
    .eq('conversation_id', conversationId)
    // Ascending: a thread reads top to bottom. The id tie-break matters — two
    // messages in the same millisecond would otherwise render in an arbitrary
    // order, and the bigserial is monotonic.
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
    .limit(200);

  return mapMessages(data ?? []);
}

/**
 * The conversation attached to a booking.
 *
 * RLS limits both tables to participants, so a non-participant simply gets
 * nothing rather than an error that confirms the conversation exists.
 */
export async function getConversationForBooking(
  bookingId: string,
): Promise<ConversationView | null> {
  const supabase = await createClient();

  const { data: conversation } = await supabase
    .from('conversations')
    .select('id, booking_id, application_id')
    .eq('booking_id', bookingId)
    .maybeSingle();

  if (!conversation) return null;

  return {
    id: conversation.id,
    bookingId: conversation.booking_id,
    applicationId: conversation.application_id,
    messages: await messagesFor(supabase, conversation.id),
  };
}

/** Conversation ids for a set of bookings, via the caller's own client (RLS: participants only). */
export async function getConversationIdsByBooking(
  bookingIds: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (bookingIds.length === 0) return map;
  const supabase = await createClient();
  const { data } = await supabase
    .from('conversations')
    .select('id, booking_id')
    .in('booking_id', bookingIds);
  for (const row of data ?? []) if (row.booking_id) map.set(row.booking_id, row.id);
  return map;
}

/** The same, addressed by conversation id — the inbox's detail view. */
export async function getConversation(id: string): Promise<ConversationView | null> {
  const supabase = await createClient();

  const { data: conversation } = await supabase
    .from('conversations')
    .select('id, booking_id, application_id')
    .eq('id', id)
    .maybeSingle();

  if (!conversation) return null;

  return {
    id: conversation.id,
    bookingId: conversation.booking_id,
    applicationId: conversation.application_id,
    messages: await messagesFor(supabase, conversation.id),
  };
}

export type InboxItem = {
  id: string;
  /** What the conversation is about, and where its context lives. */
  subject: string;
  contextHref: string | null;
  counterpartyName: string;
  lastMessage: string | null;
  lastMessageAt: string | null;
  unread: boolean;
  /** Only an accepted booking releases contact details (PRD TS-1). */
  contactUnlocked: boolean;
};

/**
 * The other party's display name, per conversation, across both rails.
 *
 * Keyed by conversation, not by user, because the caller cannot learn *who* the
 * other participant is from the tables: `conversation_participants_self_read`
 * returns only the caller's own row, so an embedded participant list never
 * contains the counterparty. That is how every thread rendered "Someone" — the
 * names were available, the key to look them up by was not. And `profiles` is
 * self **plus** staff read, gaining no third path, least of all a
 * relationship-scoped one (PRD TS-1).
 *
 * `conversation_counterparties()` (migration 0040) resolves both in the
 * database; its return type cannot express a user id, phone or email.
 */
async function counterpartyNamesByConversation(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Map<string, string>> {
  const { data, error } = await supabase.rpc('conversation_counterparties');
  if (error) {
    // Degrade to unnamed threads rather than to an empty inbox.
    console.error('[conversation_counterparties]', error.message);
    return new Map();
  }

  const names = new Map<string, string>();
  for (const row of data ?? []) {
    if (row.display_name) names.set(row.conversation_id, row.display_name);
  }
  return names;
}

/**
 * Titles of the requests the caller applied to, by application id.
 *
 * The scholar's half of the request rail: `requests` is owner-read-only (0032),
 * so the `request_applications(requests(title))` embed is null for the scholar
 * and the thread subject would read "Request". `my_application_requests()`
 * (0034) returns the title without the seeker id. Empty for a seeker, whose
 * embed already resolves.
 */
async function appliedRequestTitles(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Map<string, string>> {
  const { data, error } = await supabase.rpc('my_application_requests');
  if (error) {
    console.error('[my_application_requests]', error.message);
    return new Map();
  }
  return new Map((data ?? []).map((r) => [r.application_id, r.title]));
}

type InboxRow = {
  conversation_id: string;
  last_read_at: string | null;
  conversations: {
    id: string;
    last_message_at: string | null;
    booking_id: string | null;
    application_id: string | null;
    bookings: {
      reference: string;
      contact_unlocked_at: string | null;
      services: { name: string } | null;
    } | null;
    request_applications: { id: string; requests: { title: string } | null } | null;
  } | null;
};

/**
 * Every conversation the caller is in, most recent first.
 *
 * Not cached: an inbox showing an hour-old message as the newest one is an inbox
 * nobody trusts twice.
 */
export async function getInbox(userId: string): Promise<InboxItem[]> {
  const supabase = await createClient();

  const [{ data, error }, names, appliedTitles] = await Promise.all([
    supabase
      .from('conversation_participants')
      .select(
        `conversation_id, last_read_at,
         conversations(
           id, last_message_at, booking_id, application_id,
           bookings(reference, contact_unlocked_at, services(name)),
           request_applications(id, requests(title))
         )`,
      )
      .eq('user_id', userId),
    counterpartyNamesByConversation(supabase),
    appliedRequestTitles(supabase),
  ]);

  if (error) {
    console.error('[getInbox]', error.message);
    return [];
  }

  const rows = (data as unknown as InboxRow[]).filter((r) => r.conversations !== null);

  // The preview line needs the newest message per conversation. One `in` query
  // over the caller's conversations rather than N+1 — an inbox of thirty threads
  // would otherwise be thirty round trips.
  const ids = rows.map((r) => r.conversation_id);
  const previews = new Map<string, string>();

  if (ids.length > 0) {
    const { data: recent } = await supabase
      .from('messages')
      .select('conversation_id, body, created_at')
      .in('conversation_id', ids)
      .order('created_at', { ascending: false })
      .limit(300);

    // Descending order means the first row seen for a conversation is its
    // newest, so "set if absent" leaves the latest of each.
    for (const m of recent ?? []) {
      if (!previews.has(m.conversation_id)) previews.set(m.conversation_id, m.body);
    }
  }

  return (
    rows
      .map((r): InboxItem => {
        const c = r.conversations!;
        const booking = c.bookings;
        const application = c.request_applications;

        return {
          id: c.id,
          subject: booking
            ? (booking.services?.name ?? `Enquiry ${booking.reference}`)
            : (application?.requests?.title ??
              (application && appliedTitles.get(application.id)) ??
              'Request'),
          contextHref: booking
            ? `/dashboard/requests/${c.booking_id}`
            : application
              ? '/dashboard/applications'
              : null,
          counterpartyName: names.get(c.id) ?? 'Someone',
          lastMessage: previews.get(c.id) ?? null,
          lastMessageAt: c.last_message_at,
          unread: Boolean(
            c.last_message_at &&
            (!r.last_read_at || new Date(c.last_message_at) > new Date(r.last_read_at)),
          ),
          contactUnlocked: Boolean(booking?.contact_unlocked_at),
        };
      })
      // Conversations nobody has written in sink to the bottom rather than being
      // dropped: an application creates one before either side has spoken, and
      // hiding it would hide the way to start.
      .sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? ''))
  );
}

/** One thread's header, resolved the same way as its inbox row. */
export async function getConversationHeader(
  conversationId: string,
  userId: string,
): Promise<InboxItem | null> {
  const inbox = await getInbox(userId);
  return inbox.find((c) => c.id === conversationId) ?? null;
}
