import 'server-only';

import { createClient } from '@/lib/supabase/server';

/**
 * The reviews rail, from both sides.
 *
 * Nothing here is cached. Reviews are per-user on this surface, a scholar checking
 * whether a reply landed is the whole point of the page, and a stale answer to
 * "did my reply publish?" is worse than a slow one. The *public* copy is the
 * cached one (`getScholarReviews()` in `features/scholars`, tagged
 * `reviews:<scholarId>`), and `replyToReview` invalidates that tag.
 *
 * Names do not come from an embed and cannot. `profiles` is self-read plus staff
 * (`profiles_select_self` is `id = auth.uid() or is_staff()`), so a scholar cannot
 * read the row of the seeker who reviewed them, and `reviews(profiles(...))`
 * silently resolves to null. They come from `booking_counterparty_names()`
 * instead — a `security definer` function scoped to the caller whose return type
 * cannot express a phone number, email or date of birth (migration 0029). Every
 * review author is by construction a counterparty: the insert policy requires a
 * completed booking between the two.
 *
 * The RPC is called here rather than reused from `features/booking`, which has the
 * same helper: a feature may not import from a sibling feature, and
 * `features/messaging` already calls it directly for the same reason. The
 * duplication is eight lines and the alternative is a boundary violation.
 */
async function counterpartyNames(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Map<string, string>> {
  const { data, error } = await supabase.rpc('booking_counterparty_names');

  if (error) {
    // Degrade to unnamed rows rather than to no rows. A scholar who cannot see
    // who wrote a review can still read it and reply.
    console.error('[reviews:counterpartyNames]', error.message);
    return new Map();
  }

  return new Map(
    (data ?? [])
      .filter((r): r is { user_id: string; display_name: string } => Boolean(r.display_name))
      .map((r) => [r.user_id, r.display_name]),
  );
}

export type ReviewDimension = { label: string; value: number };

export type ReceivedReview = {
  id: string;
  rating: number;
  dimensions: ReviewDimension[];
  title: string | null;
  body: string | null;
  authorName: string;
  scholarReply: string | null;
  repliedAt: string | null;
  createdAt: string;
  /** The public profile anchor, so a scholar can see the review in context. */
  scholarSlug: string | null;
};

type ReceivedRow = {
  id: string;
  rating: number;
  knowledge: number | null;
  punctuality: number | null;
  communication: number | null;
  conduct: number | null;
  title: string | null;
  body: string | null;
  scholar_reply: string | null;
  replied_at: string | null;
  created_at: string;
  author_id: string;
  scholars: { slug: string } | null;
};

const DIMENSION_LABELS: [keyof ReceivedRow & string, string][] = [
  ['knowledge', 'Knowledge'],
  ['punctuality', 'Punctuality'],
  ['communication', 'Communication'],
  ['conduct', 'Conduct'],
];

/**
 * Reviews of the signed-in scholar, newest first.
 *
 * Hidden reviews are absent, and that is RLS rather than a filter here:
 * `reviews_public_read` is `not is_hidden or is_staff() or author_id = auth.uid()`,
 * so a moderated review does not come back for the scholar it is about. That is
 * the right answer — it is not public, it does not count towards the rating, and
 * showing it here with no way to reply would invite a reply to something nobody
 * can read.
 */
export async function getReceivedReviews(scholarId: string): Promise<ReceivedReview[]> {
  const supabase = await createClient();

  const [{ data, error }, names] = await Promise.all([
    supabase
      .from('reviews')
      .select(
        `id, rating, knowledge, punctuality, communication, conduct,
         title, body, scholar_reply, replied_at, created_at, author_id,
         scholars(slug)`,
      )
      .eq('scholar_id', scholarId)
      .order('created_at', { ascending: false }),
    counterpartyNames(supabase),
  ]);

  if (error) {
    console.error('[getReceivedReviews]', error.message);
    return [];
  }

  return (data as unknown as ReceivedRow[]).map((r) => ({
    id: r.id,
    rating: r.rating,
    dimensions: DIMENSION_LABELS.flatMap(([key, label]) => {
      const value = r[key];
      return typeof value === 'number' ? [{ label, value }] : [];
    }),
    title: r.title,
    body: r.body,
    // 'Someone' only when the author has erased their account, which
    // `booking_counterparty_names()` filters on `deleted_at`.
    authorName: names.get(r.author_id) ?? 'Someone',
    scholarReply: r.scholar_reply,
    repliedAt: r.replied_at,
    createdAt: r.created_at,
    scholarSlug: r.scholars?.slug ?? null,
  }));
}

export type ReviewInvite = {
  bookingId: string;
  reference: string;
  serviceName: string;
  scholarName: string;
  scholarSlug: string | null;
  completedAt: string | null;
};

export type WrittenReview = {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  scholarReply: string | null;
  createdAt: string;
  scholarName: string;
  scholarSlug: string | null;
};

type SeekerReviewRow = {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  scholar_reply: string | null;
  created_at: string;
  booking_id: string;
  scholar_id: string;
  scholars: { slug: string } | null;
};

type CompletedBookingRow = {
  id: string;
  reference: string;
  scholar_id: string;
  completed_at: string | null;
  services: { name: string } | null;
  scholar_row: { slug: string } | null;
};

/**
 * The seeker's two lists: engagements still owed a review, and the reviews they
 * wrote.
 *
 * `docs/10-dashboard-flows.md` §2 calls "reviews to write" the retention hook, and
 * until now the only route to it was the detail page of a booking you had to
 * remember to open.
 *
 * `bookings` and `reviews` are queried directly rather than through
 * `features/booking`, because a feature may not import from a sibling. Both are
 * scoped by RLS to the caller regardless of the `eq()` below — `bookings_party_read`
 * and the author clause of `reviews_public_read` — so the filter is for the index,
 * not for the security.
 */
export async function getSeekerReviewWork(
  userId: string,
): Promise<{ toWrite: ReviewInvite[]; written: WrittenReview[] }> {
  const supabase = await createClient();

  const [completed, reviews, names] = await Promise.all([
    supabase
      .from('bookings')
      .select(
        `id, reference, scholar_id, completed_at,
         services(name),
         scholar_row:scholars!bookings_scholar_id_fkey(slug)`,
      )
      .eq('seeker_id', userId)
      .eq('status', 'completed')
      .order('completed_at', { ascending: false, nullsFirst: false }),
    supabase
      .from('reviews')
      .select(
        'id, rating, title, body, scholar_reply, created_at, booking_id, scholar_id, scholars(slug)',
      )
      .eq('author_id', userId)
      .order('created_at', { ascending: false }),
    counterpartyNames(supabase),
  ]);

  if (completed.error) console.error('[getSeekerReviewWork:bookings]', completed.error.message);
  if (reviews.error) console.error('[getSeekerReviewWork:reviews]', reviews.error.message);

  const reviewRows = (reviews.data ?? []) as unknown as SeekerReviewRow[];
  const reviewed = new Set(reviewRows.map((r) => r.booking_id));

  const bookingRows = (completed.data ?? []) as unknown as CompletedBookingRow[];

  return {
    toWrite: bookingRows
      .filter((b) => !reviewed.has(b.id))
      .map((b) => ({
        bookingId: b.id,
        reference: b.reference,
        serviceName: b.services?.name ?? 'Engagement',
        scholarName: names.get(b.scholar_id) ?? 'Your teacher',
        scholarSlug: b.scholar_row?.slug ?? null,
        completedAt: b.completed_at,
      })),
    written: reviewRows.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body,
      scholarReply: r.scholar_reply,
      createdAt: r.created_at,
      scholarName: names.get(r.scholar_id) ?? 'Your teacher',
      scholarSlug: r.scholars?.slug ?? null,
    })),
  };
}
