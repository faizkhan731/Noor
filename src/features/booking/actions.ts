'use server';

import { updateTag } from 'next/cache';
import { createAction } from '@/lib/actions/create-action';
import { fail, ok } from '@/lib/actions/errors';
import { invalidateScholar } from '@/lib/cache/scholar-tags';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { getAlternativesForBooking } from './alternatives';
import { declineNotificationCopy } from './alternatives-rank';
import type { BookingStatus } from './schemas';
import {
  bookingIdSchema,
  cancelBookingSchema,
  confirmBookingSchema,
  createBookingSchema,
  declineBookingSchema,
} from './schemas';

const toMinor = (major: number | null | undefined): number | null =>
  major === null || major === undefined ? null : Math.round(major * 100);

/**
 * Send an enquiry.
 *
 * Two gates the UI cannot be trusted to apply:
 *   - the scholar must actually be listed
 *   - TS-2: a service involving children requires document verification
 *
 * Both are re-checked here even though search already filters on them, because
 * a booking is created from an id the client supplied.
 *
 * **Two rate limits, as `docs/08-api-design.md` §3 specifies: 5/day/user overall and
 * 2/day/user to the same scholar.** The per-pair cap is the one that matters for
 * conduct rather than load — five enquiries a day spread over five scholars is a
 * busy seeker, five to one scholar who has not replied is harassment. `booking:pair`
 * had been defined in `BUCKETS` and documented in §6 since M3 with no consumer, so
 * the cap the plan describes was not being applied at all. The coarse limit is first
 * on purpose: it bounds how many distinct pair keys one caller can open in a day.
 */
export const createBooking = createAction(
  {
    name: 'booking.create',
    schema: createBookingSchema,
    auth: 'authenticated',
    rateLimit: ['bookingCreate', { spec: 'bookingPair', scopeBy: (input) => input.scholarSlug }],
    audit: true,
  },
  async (ctx, input) => {
    const supabase = await createClient();

    const { data: scholar } = await supabase
      .from('scholars')
      .select('id, slug, status, verification_level')
      .eq('slug', input.scholarSlug)
      .maybeSingle();

    if (!scholar || scholar.status !== 'listed') {
      return fail('NOT_FOUND', 'That scholar is not accepting enquiries at the moment.');
    }

    if (scholar.id === ctx.userId) {
      return fail('VALIDATION', 'You cannot send an enquiry to yourself.');
    }

    const { data: service } = await supabase
      .from('services')
      .select('id, name, involves_minors')
      .eq('id', input.serviceId)
      .maybeSingle();

    if (!service) return fail('NOT_FOUND', 'That service is no longer offered.');

    const verified =
      scholar.verification_level === 'document_verified' ||
      scholar.verification_level === 'institution_endorsed';

    if (service.involves_minors && !verified) {
      return fail(
        'FORBIDDEN',
        'This scholar’s documents have not been verified yet, so they cannot take work involving children.',
      );
    }

    const { data: booking, error } = await supabase
      .from('bookings')
      .insert({
        seeker_id: ctx.userId!,
        scholar_id: scholar.id,
        service_id: input.serviceId,
        mode: input.mode === 'both' ? 'online' : input.mode,
        starts_on: input.startsOn ?? null,
        ends_on: input.endsOn ?? null,
        // A recurrence without a start date has nothing to recur from, and the
        // DB rejects that combination outright. Dropping the pattern here keeps
        // the failure out of the user's way for something they cannot act on.
        recurs_weekly_on: input.startsOn ? (input.recursWeeklyOn ?? null) : null,
        recurs_until: input.startsOn ? (input.recursUntil ?? null) : null,
        budget_min_minor: toMinor(input.budgetMin),
        budget_max_minor: toMinor(input.budgetMax),
        message: input.message,
      })
      .select('id, reference')
      .single();

    if (error) {
      // The dedupe index (migration 0004). A double-tap on a flaky mobile
      // connection is the common cause, so this reads as reassurance.
      if (error.code === '23505') {
        return fail(
          'CONFLICT',
          'You have already sent this scholar an enquiry for that service today. They will see it.',
        );
      }
      console.error('[booking.create]', error.message);
      return fail('INTERNAL', 'Could not send your enquiry. Please try again.');
    }

    await notify(scholar.id, {
      kind: 'booking_request',
      title: 'New enquiry',
      body: `${await ownDisplayName(ctx.userId!, 'A seeker')} is asking about ${service.name}.`,
      url: `/dashboard/requests/${booking.id}`,
    });

    updateTag(`bookings:${ctx.userId}`);
    updateTag(`bookings:${scholar.id}`);

    return ok({ id: booking.id, reference: booking.reference });
  },
);

/**
 * Accept. The transition trigger stamps `contact_unlocked_at`, which is what
 * actually releases contact details — this action does not touch that column.
 */
export const acceptBooking = createAction(
  { name: 'booking.accept', schema: bookingIdSchema, auth: 'scholar', audit: true },
  async (ctx, input) => transition(ctx.userId!, input.bookingId, 'accepted', 'scholar'),
);

export const declineBooking = createAction(
  { name: 'booking.decline', schema: declineBookingSchema, auth: 'scholar', audit: true },
  async (ctx, input) =>
    transition(ctx.userId!, input.bookingId, 'declined', 'scholar', {
      decline_reason: input.note ? `${input.reason}: ${input.note}` : input.reason,
    }),
);

export const confirmBooking = createAction(
  { name: 'booking.confirm', schema: confirmBookingSchema, auth: 'authenticated', audit: true },
  async (ctx, input) =>
    transition(ctx.userId!, input.bookingId, 'confirmed', 'either', {
      agreed_amount_minor: toMinor(input.agreedAmount),
      rate_period: input.ratePeriod,
      // Written only when the parties changed it. See `confirmBookingSchema`.
      ...(input.startsOn ? { starts_on: input.startsOn } : {}),
    }),
);

export const completeBooking = createAction(
  { name: 'booking.complete', schema: bookingIdSchema, auth: 'authenticated', audit: true },
  async (ctx, input) => transition(ctx.userId!, input.bookingId, 'completed', 'either'),
);

export const cancelBooking = createAction(
  { name: 'booking.cancel', schema: cancelBookingSchema, auth: 'authenticated', audit: true },
  async (ctx, input) =>
    transition(ctx.userId!, input.bookingId, 'cancelled', 'either', {
      cancel_reason: input.reason,
      cancelled_by: ctx.userId!,
    }),
);

/**
 * `no_show` is deliberately its own terminal state, not a flavour of cancelled.
 * They mean different things about a person and must never be averaged together
 * in a reliability statistic (docs/04 §1).
 */
export const markNoShow = createAction(
  { name: 'booking.noShow', schema: bookingIdSchema, auth: 'authenticated', audit: true },
  async (ctx, input) => transition(ctx.userId!, input.bookingId, 'no_show', 'either'),
);

// ─── Shared transition path ──────────────────────────────────────────────────
/**
 * One helper for every status change.
 *
 * The legality of a transition is decided by the database trigger, not here —
 * this only checks *who* may attempt it, then reports the trigger's verdict in
 * language a person can act on.
 */
async function transition(
  userId: string,
  bookingId: string,
  to: BookingStatus,
  who: 'scholar' | 'seeker' | 'either',
  extra: Record<string, unknown> = {},
) {
  const supabase = await createClient();

  const { data: booking } = await supabase
    .from('bookings')
    .select('id, seeker_id, scholar_id, status, service_id, services(name)')
    .eq('id', bookingId)
    .maybeSingle();

  if (!booking) return fail('NOT_FOUND', 'That enquiry no longer exists.');

  const isScholar = booking.scholar_id === userId;
  const isSeeker = booking.seeker_id === userId;

  if (!isScholar && !isSeeker) return fail('FORBIDDEN', 'That is not your enquiry.');
  if (who === 'scholar' && !isScholar) {
    return fail('FORBIDDEN', 'Only the scholar can do that.');
  }
  if (who === 'seeker' && !isSeeker) return fail('FORBIDDEN', 'Only you can do that.');

  const { error } = await supabase
    .from('bookings')
    .update({ status: to, ...extra })
    .eq('id', bookingId);

  if (error) {
    // 23514 is the transition trigger. The UI only offers legal actions, so
    // reaching this means a stale page or a forged request.
    // The date checks share the SQLSTATE with the transition trigger; tell them
    // apart, or a start date after the end date reads as "already confirmed".
    if (error.code === '23514' && /booking_dates_ordered|recurrence/.test(error.message)) {
      return fail(
        'VALIDATION',
        'That start date is after the end date already agreed. Please choose an earlier date.',
      );
    }
    if (error.code === '23514') {
      return fail(
        'ILLEGAL_TRANSITION',
        `This enquiry is already ${booking.status.replace('_', ' ')}, so that is no longer possible.`,
      );
    }
    console.error('[booking.transition]', error.message);
    return fail('INTERNAL', 'Could not update that enquiry.');
  }

  const other = isScholar ? booking.seeker_id : booking.scholar_id;
  // Written for the *recipient*, who is `other`, not the actor.
  const recipientIsSeeker = other === booking.seeker_id;
  const serviceName = booking.services?.name ?? 'your enquiry';

  /*
    A decline is told together with somewhere to go next (docs/03 UF-3: "seeker
    notified + shown 3 alternates immediately"). The count is real — the same
    `getAlternativesForBooking()` the enquiry page renders — so the notification
    never promises suggestions the page then fails to show. Read with the admin
    client because the actor is the *scholar*, who must not be the one reading
    the seeker's other enquiries (they shape who is excluded). Fails soft: a
    search problem costs the count, never the decline.
  */
  let declinedBody = `Your enquiry about ${serviceName} was declined.`;
  if (to === 'declined') {
    try {
      const alternatives = await getAlternativesForBooking(createAdminClient(), bookingId);
      declinedBody = declineNotificationCopy(serviceName, alternatives?.scholars.length ?? 0);
    } catch (err) {
      console.error('[booking.decline] alternatives', err);
    }
  }

  const messages: Record<string, string> = {
    accepted: `Your enquiry about ${serviceName} was accepted. You can now see each other’s contact details.`,
    declined: declinedBody,
    confirmed: `Terms were confirmed for ${serviceName}.`,
    // Only the seeker can review (one review per completed booking, written by
    // the seeker — docs/04 invariant 8), so telling the scholar they "can now
    // leave a review" pointed them at a form that does not exist for them.
    completed: recipientIsSeeker
      ? `${serviceName} was marked complete. You can now leave a review.`
      : `${serviceName} was marked complete. The seeker can now leave a review.`,
    cancelled: `${serviceName} was cancelled.`,
    no_show: `${serviceName} was marked as a no-show.`,
  };

  if (messages[to]) {
    await notify(other, {
      kind: 'booking_update',
      title: 'Enquiry update',
      body: messages[to]!,
      /*
        One route, not a ternary. Two bugs lived on this line.

        `/dashboard/enquiries/[id]` has never existed — both parties read a
        booking at `/dashboard/requests/[id]`, which works out `viewerIsScholar`
        for itself — so that branch was a 404. And the ternary was keyed on
        `isScholar`, meaning the *actor*, while the recipient is `other`: it
        picked the dead branch precisely when the notification was going to the
        seeker. Same defect shape as the review notification's
        `/dashboard/reviews`; both are now checked against routes that exist.
      */
      // A decline lands on the suggestions, not the top of the page.
      url: `/dashboard/requests/${bookingId}${to === 'declined' ? '#alternatives' : ''}`,
    });
  }

  updateTag(`bookings:${booking.seeker_id}`);
  updateTag(`bookings:${booking.scholar_id}`);
  // The profile is cached under `scholar:<slug>`, not the id — the old
  // `scholar:${scholar_id}` tag matched nothing. If RLS hides the row (an
  // unlisted scholar, read by the seeker), the list tag is still refreshed.
  const { data: scholarRow } = await supabase
    .from('scholars')
    .select('slug')
    .eq('id', booking.scholar_id)
    .maybeSingle();
  invalidateScholar({ scholarId: booking.scholar_id, slug: scholarRow?.slug ?? null });

  return ok({ status: to });
}

/**
 * The caller's own display name, for a notification sent to the other party.
 *
 * The caller's **own** row, read through the per-user client — `profiles` is
 * self-read, so this needs no wider path, and it selects the two name columns
 * only: nothing that could carry a phone number or an email address reaches a
 * notification or the email it queues (PRD TS-1).
 */
async function ownDisplayName(userId: string, fallback: string): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('display_name, full_name')
    .eq('id', userId)
    .maybeSingle();
  if (error) console.error('[booking.ownDisplayName]', error.message);
  return data?.display_name?.trim() || data?.full_name?.trim() || fallback;
}

/**
 * Notifications are written with the admin client: `notifications` is
 * insert-only from the server, and the recipient is by definition not the
 * caller, so RLS would correctly refuse.
 */
async function notify(
  userId: string,
  n: { kind: 'booking_request' | 'booking_update'; title: string; body: string; url: string },
) {
  try {
    await createAdminClient().from('notifications').insert({
      user_id: userId,
      kind: n.kind,
      title: n.title,
      body: n.body,
      url: n.url,
    });
  } catch (err) {
    // A missed notification must not fail the booking action itself.
    console.error('[booking.notify]', err);
  }
}
