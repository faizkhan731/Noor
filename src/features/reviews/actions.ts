'use server';

import { updateTag } from 'next/cache';

import { createAction } from '@/lib/actions/create-action';
import { fail, ok } from '@/lib/actions/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

// Only async functions may be exported from a `'use server'` file. The schemas
// that used to sit here are in ./schemas.ts, which explains what goes wrong when
// they do not.
import { replyToReviewSchema, reportReviewSchema, submitReviewSchema } from './schemas';

/**
 * Write a review.
 *
 * The integrity rule — a review may only exist against a completed booking the
 * author owns — is enforced by the RLS insert policy and a UNIQUE constraint
 * (migration 0004). This action re-checks only so the user gets a sentence they
 * can act on instead of a constraint violation.
 */
export const submitReview = createAction(
  { name: 'review.submit', schema: submitReviewSchema, auth: 'authenticated', audit: true },
  async (ctx, input) => {
    const supabase = await createClient();

    const { data: booking } = await supabase
      .from('bookings')
      .select('id, scholar_id, seeker_id, status, scholars(slug)')
      .eq('id', input.bookingId)
      .maybeSingle();

    if (!booking) return fail('NOT_FOUND', 'That booking no longer exists.');
    if (booking.seeker_id !== ctx.userId) {
      return fail('FORBIDDEN', 'Only the person who made the booking can review it.');
    }
    if (booking.status !== 'completed') {
      return fail(
        'VALIDATION',
        'A review can only be written once the engagement is marked complete.',
      );
    }

    const { error } = await supabase.from('reviews').insert({
      booking_id: input.bookingId,
      scholar_id: booking.scholar_id,
      author_id: ctx.userId!,
      rating: input.rating,
      knowledge: input.knowledge ?? null,
      punctuality: input.punctuality ?? null,
      communication: input.communication ?? null,
      conduct: input.conduct ?? null,
      title: input.title || null,
      body: input.body || null,
    });

    if (error) {
      if (error.code === '23505') {
        return fail('CONFLICT', 'You have already reviewed this booking.');
      }
      console.error('[review.submit]', error.message);
      return fail('INTERNAL', 'Could not save your review.');
    }

    const slug = booking.scholars?.slug;

    await createAdminClient().from('notifications').insert({
      user_id: booking.scholar_id,
      kind: 'review',
      title: 'You received a review',
      body: 'Read it and add one public reply from your dashboard.',
      /*
          `/dashboard/reviews` did not exist when this notification was written,
          so every review notification ever sent linked to a 404; the Critical
          pass pointed it at the public anchor as the only real destination.
          The route exists now and is the *actionable* one — the reply can be
          written nowhere else, and the page links on to the public profile for
          anyone who only wants to look. So this points back at the dashboard,
          and the body says what you can do there.
        */
      url: '/dashboard/reviews',
    });

    if (slug) updateTag(`scholar:${slug}`);
    updateTag(`reviews:${booking.scholar_id}`);
    updateTag('scholars');

    return ok({ submitted: true });
  },
);

/**
 * The scholar's single public reply.
 *
 * A right of reply matters — a review a scholar cannot answer is a verdict, not
 * feedback. But only one, and they can never touch the rating or the text: the
 * database trigger `protect_review_content` enforces both, because RLS can
 * restrict rows but not columns.
 */
export const replyToReview = createAction(
  {
    name: 'review.reply',
    schema: replyToReviewSchema,
    auth: 'scholar',
    audit: true,
  },
  async (ctx, input) => {
    const supabase = await createClient();

    const { data: review } = await supabase
      .from('reviews')
      .select('id, scholar_id, scholar_reply, scholars(slug)')
      .eq('id', input.reviewId)
      .maybeSingle();

    if (!review || review.scholar_id !== ctx.userId) {
      return fail('NOT_FOUND', 'That review is not yours to reply to.');
    }
    if (review.scholar_reply) {
      return fail('CONFLICT', 'You have already replied to this review.');
    }

    const { error } = await supabase
      .from('reviews')
      .update({ scholar_reply: input.reply })
      .eq('id', input.reviewId);

    if (error) {
      console.error('[review.reply]', error.message);
      return fail('INTERNAL', 'Could not save your reply.');
    }

    /*
      Both tags, and both are needed: `scholar:<slug>` is the profile page's own
      cached read and `reviews:<id>` is the review list inside it.

      Measured behaviour worth knowing before you debug this, recorded in full as
      ADR-006 (`docs/adr/006-update-tag-prerender-staleness.md`): on a route that was
      **prerendered at build time** (`/scholars/[slug]` has `generateStaticParams`),
      `updateTag` does not behave the way its documentation promises. The docs say
      "the next request will wait to fetch fresh data rather than serving stale
      content"; what actually happens is that the first request after the write
      serves the build-time prerender and refreshes in the background, and the
      *second* request is fresh. Measured on Next 16.2 against a production build,
      in three brand-new browser contexts, so it is the server and not a client
      cache: context #1 saw the old page, context #2 saw the new one.
      `revalidatePath('/scholars/<slug>')` alongside these makes no difference —
      tried, measured, and removed again rather than left in as a charm.

      The consequence is one stale load, for the scholar who just replied, on a
      page whose reply is already visible on their dashboard. The alternative —
      taking `getScholarReviews()` out of the cache and streaming it — would make
      every public profile view slower for every visitor to spare one person one
      refresh, which is the wrong trade. Recorded rather than papered over; the
      e2e spec asserts the reply *does* reach the profile, retrying across a
      reload, which still fails if either tag is ever dropped.
    */
    const slug = review.scholars?.slug;
    if (slug) updateTag(`scholar:${slug}`);
    updateTag(`reviews:${ctx.userId}`);

    return ok({ replied: true });
  },
);

/**
 * Report a review.
 *
 * A report mentioning a child's safety is routed to a separate, admin-only
 * queue rather than general moderation (docs/03 UF-7). That routing happens
 * here, on the reason the reporter chose, so it cannot depend on a moderator
 * noticing.
 */
export const reportReview = createAction(
  {
    name: 'review.report',
    schema: reportReviewSchema,
    auth: 'authenticated',
    rateLimit: 'report',
    audit: true,
  },
  async (ctx, input) => {
    const supabase = await createClient();

    const { error } = await supabase.from('reports').insert({
      reporter_id: ctx.userId!,
      subject_type: 'review',
      subject_id: input.reviewId,
      reason: input.reason,
      details: input.details ?? null,
      is_safeguarding: input.reason === 'safeguarding',
    });

    if (error) {
      console.error('[review.report]', error.message);
      return fail('INTERNAL', 'Could not send that report.');
    }

    return ok({ reported: true });
  },
);
