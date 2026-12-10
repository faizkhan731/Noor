import { expect, test } from '@playwright/test';

import { deleteEnquiries, releaseEnquiryLimits } from './support/db';
import { LISTED_SCHOLAR, runMarker, storageStateFor } from './support/roles';

/**
 * UF-1 — Seeker: discover → enquire. The money flow.
 *
 * The one journey that, if broken, means the product does nothing. It is also
 * the journey most exposed to the failure mode this codebase keeps producing:
 * content that is present in the response and invisible on screen. So every
 * assertion here is `toBeVisible` (an `offsetParent` check) or a real
 * interaction, never `toContainText` against the document.
 */

test.describe('UF-1 · discover → enquire', () => {
  test('a visitor can search from the home page and reach a profile', async ({ page }) => {
    await page.goto('/');

    // The hero search is the documented entry point, and it is a client
    // component outside any boundary — driving it proves it hydrated.
    const city = page.getByLabel(/where|city/i).first();
    await expect(city).toBeVisible();
    await city.fill('Delhi');
    await page
      .getByRole('button', { name: /search|find/i })
      .first()
      .click();

    await expect(page).toHaveURL(/\/scholars/);

    const heading = page.getByRole('heading', { level: 2, name: /\d+ scholars?/ });
    await expect(heading).toBeVisible();

    const cards = page.locator('ul.flex-col > li').filter({ has: page.locator('h3') });
    await expect(cards.first()).toBeVisible();
  });

  test('filters narrow the result set and stay in the URL', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/scholars');

    const heading = page.getByRole('heading', { level: 2, name: /\d+ scholars?/ });
    await expect(heading).toBeVisible();
    const before = Number((await heading.textContent())?.match(/\d+/)?.[0] ?? 0);
    expect(before).toBeGreaterThan(0);

    // URL *is* the state (UF-1) — so the filter must survive a reload, which is
    // what makes a result set shareable.
    // `main`-scoped so a copy still sitting in React's hidden staging container
    // (outside `main`, mid-reveal) cannot make the locator ambiguous.
    await page.locator('main aside input[name="verified"]').check();
    await expect(page).toHaveURL(/verified=1/);

    await page.reload();
    await expect(page.locator('main aside input[name="verified"]')).toBeChecked();

    const after = Number((await heading.textContent())?.match(/\d+/)?.[0] ?? 0);
    expect(after).toBeLessThanOrEqual(before);
  });

  test('an empty result set explains itself rather than showing nothing', async ({ page }) => {
    await page.goto('/scholars?q=zzzzzzzznobodyhasthisname');

    await expect(page.getByRole('heading', { level: 2, name: /0 scholars?/ })).toBeVisible();

    // A blank panel is a bug, not an empty state. Something addressed to the
    // reader has to be on screen.
    const main = page.locator('main');
    await expect(main).toContainText(/no |nothing|try|widen|adjust/i);
  });

  test('a signed-out enquiry is not lost — it sends the visitor to sign in', async ({ page }) => {
    await page.goto(`/scholars/${LISTED_SCHOLAR.slug}`);
    await expect(page.getByRole('heading', { level: 1, name: LISTED_SCHOLAR.name })).toBeVisible();

    // Auth is deferred to the last possible moment (UF-1). The composer is
    // offered to everyone; the wall comes at submit.
    const message = page.getByLabel(/your message/i);
    await expect(message).toBeVisible();
    await message.fill('Assalamu alaikum — asking about weekly Qur’an lessons for my son.');

    await page.getByRole('button', { name: /send enquiry/i }).click();

    // The action answers UNAUTHENTICATED and the form stashes the draft, so the
    // visitor lands on login rather than losing what they typed.
    await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });
  });
});

test.describe('UF-1 · profile facts', () => {
  test('an optional field shows when stated and shows nothing when not', async ({ page }) => {
    // Marital status is self-declared and optional. Both halves matter: a stated
    // value has to reach the public profile, and an unstated one must render as
    // *nothing* rather than as a default. Asserting only the first would let
    // `null` quietly display as "Single", which is a false statement about a
    // person rather than a cosmetic bug.
    await page.goto('/scholars/hafiz-bilal-ahmed');
    await expect(page.getByText('Married', { exact: true })).toBeVisible();

    await page.goto('/scholars/mufti-zaid-rahmani');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(
      page.getByText(/^(Single|Married|Divorced|Widowed)$/),
      'an unstated marital status must not render at all',
    ).toHaveCount(0);
  });
});

test.describe('UF-1 · signed in as a seeker', () => {
  test.use({ storageState: storageStateFor('seeker') });

  test('a seeker can send an enquiry and find it in their enquiries', async ({ page }) => {
    const marker = runMarker('enquiry');
    // `createBooking` permits one enquiry per scholar per service per day, so
    // the `finally` below releases the slot rather than locking the next run
    // out of it. The *counter* needs releasing too and is a separate thing: the
    // day's `booking:pair` budget is 2 to one scholar, and this file plus spec 03
    // spend four on the seeded scholar between them.
    await releaseEnquiryLimits();

    await page.goto(`/scholars/${LISTED_SCHOLAR.slug}`);
    await expect(page.getByRole('heading', { level: 1, name: LISTED_SCHOLAR.name })).toBeVisible();

    try {
      // A different service from `03-enquiry-lifecycle.spec.ts`, on purpose:
      // `createBooking` allows one enquiry per scholar per *service* per day, and
      // spec files run in parallel workers, so sharing a service makes whichever
      // file loses the race fail with a duplicate refusal.
      await page.getByLabel(/what do you need\?/i).selectOption({ index: 2 });
      await page.getByLabel(/your message/i).fill(`Weekly lessons please. ${marker}`);
      await page.getByRole('button', { name: /send enquiry/i }).click();

      // The form is replaced by a confirmation rather than navigating, so this
      // is the signal that the action succeeded.
      await expect(page.getByText(/your enquiry is on its way/i)).toBeVisible({
        timeout: 20_000,
      });

      // And it must be discoverable from the seeker's own list afterwards —
      // that is the promise the confirmation implies.
      await page.goto('/dashboard/requests');
      await expect(page.getByRole('heading', { level: 1, name: /my enquiries/i })).toBeVisible();
      await expect(page.getByText(marker, { exact: false })).toBeVisible({ timeout: 15_000 });
    } finally {
      await deleteEnquiries(marker);
    }
  });
});
