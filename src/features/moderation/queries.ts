import 'server-only';

import { createClient } from '@/lib/supabase/server';

export type OpenReportCounts = {
  open: number;
  safeguarding: number;
};

/**
 * How much moderation work is waiting.
 *
 * No `is_safeguarding` filter, for the same reason `/admin/reports` has none:
 * the partition is enforced by RLS, so a moderator's query simply does not
 * return those rows. Filtering here would turn a database guarantee into a UI
 * convention — and the count on a moderator's screen would then be one
 * forgotten `.eq()` away from telling them a safeguarding report exists (docs/03
 * UF-7). What each role sees counted is exactly what that role can open.
 */
export type ContactMessage = {
  id: string;
  topic: 'support' | 'safeguarding' | 'verification' | 'press';
  name: string;
  email: string;
  message: string;
  createdAt: string;
};

/**
 * The contact inbox (PRD C11).
 *
 * No topic filter, for exactly the reason `/admin/reports` has no
 * `is_safeguarding` filter: the partition is the RLS policy on
 * `contact_messages`, so a moderator's query does not return safeguarding rows at
 * all. Filtering here would make the partition a UI convention that one forgotten
 * `.neq()` could undo.
 */
export async function getContactMessages(): Promise<ContactMessage[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('contact_messages')
    .select('id, topic, name, email, message, created_at')
    .eq('status', 'open')
    .order('created_at');

  if (error) {
    console.error('[getContactMessages]', error.message);
    return [];
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    topic: row.topic as ContactMessage['topic'],
    name: row.name,
    email: row.email,
    message: row.message,
    createdAt: row.created_at,
  }));
}

export async function getOpenReportCounts(): Promise<OpenReportCounts> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('reports')
    .select('is_safeguarding')
    .eq('status', 'open');

  if (error) {
    console.error('[getOpenReportCounts]', error.message);
    return { open: 0, safeguarding: 0 };
  }

  const rows = data ?? [];
  return {
    open: rows.length,
    safeguarding: rows.filter((r) => r.is_safeguarding).length,
  };
}

/* ─── The report queue ────────────────────────────────────────────────────── */

export type ReportSubjectView = {
  /** What the report is about, in words: a name, a review title, an excerpt. */
  label: string;
  /** Where a moderator can look at it, or null when there is nowhere to go. */
  href: string | null;
  /** Secondary line: whose review, which enquiry. */
  detail: string | null;
};

export type OpenReport = {
  id: string;
  subjectType: string;
  subjectId: string;
  /** Whether "Action" can also take the subject down (a review or a request). */
  takedown: 'review' | 'request' | null;
  /** The subject is already down, so offering to take it down would be a no-op. */
  subjectDown: boolean;
  reason: string;
  details: string | null;
  isSafeguarding: boolean;
  createdAt: string;
  subject: ReportSubjectView;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EXCERPT_MAX = 90;

const excerpt = (text: string | null | undefined): string | null => {
  const t = text?.replace(/\s+/g, ' ').trim();
  if (!t) return null;
  return t.length > EXCERPT_MAX ? `${t.slice(0, EXCERPT_MAX)}…` : t;
};

const personName = (p: { display_name: string | null; full_name: string | null } | null) =>
  p?.display_name?.trim() || p?.full_name?.trim() || null;

/**
 * Open reports, oldest first, each with its subject resolved to a name and a link.
 *
 * The queue used to print `subject_id` — a bare uuid — so a moderator triaging
 * "harassment on a review" had to go and find the review by hand. Each subject is
 * resolved here with one batched read per kind, under the moderator's **own
 * session**: the same RLS that decides what they may see in the product decides
 * what they see named here, and a subject they cannot read comes back as
 * "no longer available" rather than through a privileged client.
 *
 * No `is_safeguarding` filter, for the reason at the top of this file: the
 * partition is RLS on `reports`, and a moderator's query simply does not return
 * those rows.
 *
 * Names only. A subject's phone, email or address is never selected — the
 * moderator needs to know *what* was reported, not how to reach its author.
 */
export async function getOpenReports(): Promise<OpenReport[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('reports')
    .select('id, subject_type, subject_id, reason, details, is_safeguarding, created_at')
    .eq('status', 'open')
    .order('created_at');

  if (error) {
    console.error('[getOpenReports]', error.message);
    return [];
  }

  const reports = data ?? [];
  const idsOf = (type: string, valid: (id: string) => boolean = (id) => UUID.test(id)) => [
    ...new Set(
      reports
        .filter((r) => r.subject_type === type && valid(r.subject_id))
        .map((r) => r.subject_id),
    ),
  ];

  const reviewIds = idsOf('review');
  const bookingIds = idsOf('booking');
  const requestIds = idsOf('request');
  const messageIds = idsOf('message', (id) => /^\d{1,18}$/.test(id)).map(Number);
  // The enquiry page reports a *conversation* under `message` — its uuid, not a
  // message's bigint id — so those used to resolve as "No longer available".
  // They are resolved here as the conversation they are, through the booking or
  // the request it belongs to. Staff read conversations under
  // `conversations_participant_read` (`… or is_staff()`).
  const conversationIds = idsOf('message');

  const [reviews, bookings, messages, requests, conversations] = await Promise.all([
    reviewIds.length
      ? supabase
          .from('reviews')
          .select('id, title, body, rating, scholar_id, is_hidden')
          .in('id', reviewIds)
      : null,
    bookingIds.length
      ? supabase
          .from('bookings')
          .select('id, reference, status, seeker_id, scholar_id')
          .in('id', bookingIds)
      : null,
    messageIds.length
      ? supabase.from('messages').select('id, body, sender_id').in('id', messageIds)
      : null,
    // Staff read `requests` under `requests_owner_all`'s USING clause. The
    // poster's id is not selected: triage needs to know *what* was posted.
    requestIds.length
      ? supabase
          .from('requests')
          .select('id, reference, title, status, removed_at')
          .in('id', requestIds)
      : null,
    conversationIds.length
      ? supabase
          .from('conversations')
          .select('id, bookings(id, reference, status), request_applications(requests(title))')
          .in('id', conversationIds)
      : null,
  ]);

  // Every person a subject points at, resolved in one read of names.
  const people = new Set<string>([...idsOf('profile'), ...idsOf('scholar')]);
  for (const r of reviews?.data ?? []) people.add(r.scholar_id);
  for (const b of bookings?.data ?? []) {
    people.add(b.seeker_id);
    people.add(b.scholar_id);
  }
  for (const m of messages?.data ?? []) people.add(m.sender_id);

  const scholarIds = [
    ...new Set([...idsOf('scholar'), ...(reviews?.data ?? []).map((r) => r.scholar_id)]),
  ];

  const [profiles, scholars] = await Promise.all([
    people.size
      ? supabase
          .from('profiles')
          .select('id, full_name, display_name')
          .in('id', [...people])
      : null,
    scholarIds.length
      ? supabase.from('scholars').select('id, slug, status').in('id', scholarIds)
      : null,
  ]);

  const nameOf = new Map((profiles?.data ?? []).map((p) => [p.id, personName(p)]));
  const scholarOf = new Map((scholars?.data ?? []).map((s) => [s.id, s]));
  const reviewOf = new Map((reviews?.data ?? []).map((r) => [r.id, r]));
  const bookingOf = new Map((bookings?.data ?? []).map((b) => [b.id, b]));
  const messageOf = new Map((messages?.data ?? []).map((m) => [String(m.id), m]));
  const requestOf = new Map((requests?.data ?? []).map((r) => [r.id, r]));
  const conversationOf = new Map((conversations?.data ?? []).map((c) => [c.id, c]));

  const usersHref = (name: string | null | undefined) =>
    name ? `/admin/users?q=${encodeURIComponent(name)}` : null;
  /** A listed profile has a public page; anything else is found in the console. */
  const scholarHref = (s: { slug: string; status: string } | undefined) =>
    s
      ? s.status === 'listed'
        ? `/scholars/${s.slug}`
        : `/admin/scholars?q=${encodeURIComponent(s.slug)}`
      : null;

  const gone: ReportSubjectView = { label: 'No longer available', href: null, detail: null };

  function resolve(type: string, id: string): ReportSubjectView {
    switch (type) {
      case 'scholar': {
        const s = scholarOf.get(id);
        const name = nameOf.get(id) ?? s?.slug;
        return name
          ? { label: name, href: scholarHref(s), detail: s ? `Teacher · ${s.status}` : null }
          : gone;
      }
      case 'profile': {
        const name = nameOf.get(id);
        return name ? { label: name, href: usersHref(name), detail: 'Account' } : gone;
      }
      case 'review': {
        const r = reviewOf.get(id);
        if (!r) return gone;
        const teacher =
          nameOf.get(r.scholar_id) ?? scholarOf.get(r.scholar_id)?.slug ?? 'a teacher';
        return {
          label: excerpt(r.title) ?? excerpt(r.body) ?? `${r.rating}-star review`,
          href: `/admin/reviews#review-${r.id}`,
          detail: `${r.rating}-star review of ${teacher}`,
        };
      }
      case 'booking': {
        const b = bookingOf.get(id);
        if (!b) return gone;
        const seeker = nameOf.get(b.seeker_id) ?? 'a seeker';
        const teacher = nameOf.get(b.scholar_id) ?? 'a teacher';
        return {
          label: `Enquiry ${b.reference}`,
          href: `/admin/bookings?status=${b.status}#booking-${b.id}`,
          detail: `${seeker} → ${teacher} · ${b.status.replace(/_/g, ' ')}`,
        };
      }
      case 'message': {
        const m = messageOf.get(id);
        if (!m) {
          const c = conversationOf.get(id);
          if (!c) return gone;
          if (c.bookings) {
            return {
              label: `Conversation on enquiry ${c.bookings.reference}`,
              href: `/admin/bookings?status=${c.bookings.status}#booking-${c.bookings.id}`,
              detail: 'The whole conversation was reported',
            };
          }
          const title = c.request_applications?.requests?.title;
          return {
            label: title ? `Conversation about “${excerpt(title)}”` : 'A conversation',
            href: null,
            detail: 'The whole conversation was reported',
          };
        }
        const sender = nameOf.get(m.sender_id);
        // There is no staff view of a conversation, so the link is to the sender.
        return {
          label: `“${excerpt(m.body) ?? '…'}”`,
          href: usersHref(sender),
          detail: sender ? `Message from ${sender}` : 'Message',
        };
      }
      case 'request': {
        const r = requestOf.get(id);
        if (!r) return gone;
        return {
          label: excerpt(r.title) ?? `Request ${r.reference}`,
          // Searched by reference, so the link lands on the one row however old
          // it is — the console lists only the sixty most recent.
          href: `/admin/requests?q=${encodeURIComponent(r.reference)}`,
          detail: `Request ${r.reference} · ${r.removed_at ? 'taken down' : r.status}`,
        };
      }
      default:
        return gone;
    }
  }

  const takedownOf = (type: string): OpenReport['takedown'] =>
    type === 'review' || type === 'request' ? type : null;

  return reports.map((r) => ({
    id: r.id,
    subjectType: r.subject_type,
    subjectId: r.subject_id,
    takedown: takedownOf(r.subject_type),
    subjectDown:
      r.subject_type === 'request'
        ? Boolean(requestOf.get(r.subject_id)?.removed_at)
        : r.subject_type === 'review'
          ? Boolean(reviewOf.get(r.subject_id)?.is_hidden)
          : false,
    reason: r.reason,
    details: r.details,
    isSafeguarding: r.is_safeguarding,
    createdAt: r.created_at,
    subject: resolve(r.subject_type, r.subject_id),
  }));
}
