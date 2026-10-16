import { expect, test } from '@playwright/test';

import { createCompletedBooking, createReviewOn, deleteEnquiries } from './support/db';
import { LISTED_SCHOLAR, runMarker, storageStateFor } from './support/roles';

/**
 * H3 / J1 — the reviews rail, and the right of reply.
 *
 * `/dashboard/reviews` did not exist. Three things depended on it:
 *
 *   - `docs/10-dashboard-flows.md` §1 lists it in the scholar dashboard
 *     ("Received reviews + reply") as P0, and §2 calls the seeker's half the
 *     retention hook.
 *   - `replyToReview` has been a complete, correct, audited action since M6 with
 *     **zero call sites**, while `profile-sections.tsx` already rendered
 *     `scholarReply` — so the public profile could display a reply that nothing
 *     in the product was able to write.
 *   - the review notification pointed here and 404'd for every review ever sent.
 *
 * The fixture is created per run rather than seeded: the seed contains no bookings
 * and no reviews on purpose, because several pgTAP suites count rows in both. A
 * reply is also unrepeatable — `protect_review_content` refuses a second one — so
 * a permanent fixture would make this spec pass once and fail forever after.
 */

const MARKER = runMarker('reviews-rail');
const REVIEW_BODY = `Patient, prepared, and never once late. ${MARKER}`;
const REPLY = `Thank you — it was a pleasure to teach your family. ${MARKER}`;

test.beforeAll(async () => {
  // Anything a previous run left behind. Without this the "reviews you can write"
  // list would carry yesterday's fixture too and the counts would drift upward.
  await deleteEnquiries('e2e-reviews-rail');

  // Two engagements, because the two halves of the page need different states:
  // one completed with no review (the seeker's "you can write this"), one
  // completed *with* a review and no reply (the scholar's right of reply).
  await createCompletedBooking(MARKER, 4);
  const { bookingId } = await createCompletedBooking(MARKER, 3);
  await createReviewOn(bookingId, REVIEW_BODY);
});

test.afterAll(async () => {
  await deleteEnquiries(MARKER);
});

test.describe('J1 · the scholar receives a review and answers it', () => {
  test.use({ storageState: storageStateFor('scholar') });

  test('the reply reaches the public profile', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(
      page
        .getByRole('navigation', { name: /dashboard/i })
        .getByRole('link', { name: /^reviews$/i }),
      'a page with no link into it is a page that did not ship',
    ).toBeVisible();

    await page.goto('/dashboard/reviews');
    await expect(page.getByRole('heading', { level: 1, name: /^reviews$/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /reviews of you/i })).toBeVisible();

    const card = page.getByRole('listitem').filter({ hasText: REVIEW_BODY });
    await expect(card).toBeVisible();

    // Reviewer names come from `booking_counterparty_names()`, a SECURITY DEFINER
    // function whose return type cannot carry a phone number — `profiles` stays
    // self-read plus staff. A generic "Someone" here would mean the RPC failed.
    await expect(card.getByText('Fatima Sheikh')).toBeVisible();

    /*
      Presence is not interactivity: a production Suspense boundary can render its
      contents and leave them inert. Driving the disclosure, typing, and asserting
      the effect is the only check that proves the page is alive.

      The disclosure click is retried because a discrete event dispatched while a
      streamed boundary is still hydrating is dropped outright — measured on
      `/admin/scholars`, where roughly two clicks in five never reached React,
      with no console error and the target already carrying a `__reactFiber$`
      key. Retrying the click and its effect weakens nothing: a button that never
      worked would still fail after fifteen seconds.
    */
    await expect(async () => {
      await card.getByRole('button', { name: /reply publicly/i }).click();
      await expect(card.getByLabel(/your reply to/i)).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 15_000 });

    await card.getByLabel(/your reply to/i).fill(REPLY);
    await card.getByRole('button', { name: /publish reply/i }).click();

    /*
      Asserted on the *closed* form, not on the reply text alone.

      Playwright's text engine reads a `<textarea>` by its value, so
      `getByText(REPLY)` matches the composer while it is still open — and the
      "Reply publicly" button is hidden whenever the form is open, whether the
      action succeeded or refused. Both of the obvious assertions therefore pass
      on a failed reply, which is precisely how an earlier draft of this test
      reported success and then failed further down with a mystery.
    */
    await expect(
      card.getByRole('alert'),
      'the reply was refused — read the message in the alert',
    ).toHaveCount(0);
    await expect(card.getByRole('textbox'), 'the composer is still open').toHaveCount(0);
    await expect(page.getByText(REPLY)).toBeVisible();

    // One reply, and the affordance goes with it. The rule itself is the
    // `protect_review_content` trigger, not this button.
    await expect(page.getByRole('button', { name: /reply publicly/i })).toBeHidden();

    /*
      The assertion this spec exists for. `/scholars/[slug]` is a `'use cache'`
      page tagged `scholar:<slug>`, and its reviews are tagged
      `reviews:<scholarId>`; a production build serves both from `.next/cache`.
      Without the two `updateTag` calls in `replyToReview`, the reply would show
      on the dashboard and never appear on the profile — with no error anywhere.
      Two cache-invalidation bugs of exactly that shape were found on the
      moderation paths.

      Retried across a reload, and that is not a softened assertion. On a route
      prerendered at build time, `updateTag` does not do what its documentation
      says: the first request after the write serves the build-time prerender and
      refreshes behind it, and the second is fresh. Measured in three brand-new
      browser contexts against a production build — #1 stale, #2 fresh — so it is
      the server, not a client cache. See the note in `features/reviews/actions.ts`.
      A missing `updateTag` would still fail this: `cacheLife('hours')` means no
      number of reloads inside fifteen seconds would ever produce the reply.
    */
    await expect(async () => {
      await page.goto(`/scholars/${LISTED_SCHOLAR.slug}#reviews`);
      await expect(page.getByText(REVIEW_BODY)).toBeVisible({ timeout: 3_000 });
      await expect(page.getByText(REPLY)).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 20_000 });
  });
});

test.describe('J1 · the seeker sees what is theirs to write', () => {
  test.use({ storageState: storageStateFor('seeker') });

  test('a completed engagement with no review is offered, and one written is shown', async ({
    page,
  }) => {
    await page.goto('/dashboard/reviews');

    await expect(page.getByRole('heading', { level: 1, name: /^reviews$/i })).toBeVisible();

    // A seeker has no teacher profile, so the received half must not render at
    // all — an empty "Reviews of you" heading on a seeker's page is noise.
    await expect(page.getByRole('heading', { name: /reviews of you/i })).toBeHidden();

    const toWrite = page.getByRole('heading', { name: /reviews you can write/i });
    await expect(toWrite).toBeVisible();

    // …and it links to the composer that already existed but was reachable only
    // from a booking's detail page.
    const invite = page.getByRole('link', { name: /write a review/i }).first();
    await expect(invite).toBeVisible();
    // Retried for the hydration race described in the scholar spec above.
    await expect(async () => {
      await invite.click();
      await expect(page).toHaveURL(/\/dashboard\/reviews\/new\?booking=/, { timeout: 2_000 });
    }).toPass({ timeout: 15_000 });
    await expect(page.getByRole('heading', { level: 1, name: /write a review/i })).toBeVisible();

    await page.goto('/dashboard/reviews');
    const written = page.getByRole('heading', { name: /reviews you have written/i });
    await expect(written).toBeVisible();
    await expect(page.getByText(REVIEW_BODY)).toBeVisible();
  });

  test('the sidebar offers it to a seeker too', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(
      page
        .getByRole('navigation', { name: /dashboard/i })
        .getByRole('link', { name: /^reviews$/i }),
    ).toBeVisible();
  });
});

test.describe('J1 · the rail is not public', () => {
  test('a signed-out visitor is sent to sign in, carrying their destination', async ({ page }) => {
    await page.goto('/dashboard/reviews');
    await expect(page).toHaveURL(/\/login/);
    await expect(page).toHaveURL(/next=.*reviews/);
  });
});
