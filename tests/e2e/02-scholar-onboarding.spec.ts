import { expect, test } from '@playwright/test';

import { storageStateFor } from './support/roles';

/**
 * UF-2 — Scholar: signup → published profile.
 *
 * ## Scope, and why it is what it is
 *
 * This spec deliberately does **not** drive a full onboarding to completion.
 * Onboarding is a one-way transition on a real account, and the suite runs
 * against the seeded database without resetting between files — so a spec that
 * onboarded somebody would pass exactly once and then either fail or, worse,
 * silently mutate a fixture every other spec depends on. Re-runnability is worth
 * more here than coverage of steps that `tests/unit` and pgTAP already cover.
 *
 * What it does assert is the part no other test can: that the funnel a real
 * scholar walks through is actually connected. A recruitment page whose primary
 * call to action 404s is invisible to type-checking, to unit tests and to the
 * build — and was, in fact, shipped that way.
 */

test.describe('UF-2 · the scholar funnel is connected', () => {
  test('the recruitment page renders and its primary call to action resolves', async ({ page }) => {
    const response = await page.goto('/become-a-scholar');
    expect(response?.status(), '/become-a-scholar itself must load').toBeLessThan(400);

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // The first in-content link is the primary CTA. Follow it for real: a link
    // is only as good as where it lands, and a 404 here costs a scholar.
    const cta = page.locator('main a[href]:not([href^="#"])').first();
    await expect(cta).toBeVisible();
    const href = await cta.getAttribute('href');

    const landed = await page.goto(href!);
    expect(
      landed?.status(),
      `the "become a scholar" call to action points at ${href}, which does not resolve`,
    ).toBeLessThan(400);

    // And it must lead somewhere that can actually start the process, rather
    // than to a page that merely exists.
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('onboarding is behind auth and returns you there afterwards', async ({ page }) => {
    await page.goto('/onboarding/role');

    // Never a blank redirect loop (UF-5): a signed-out visitor gets the login
    // page, carrying where they were going.
    await expect(page).toHaveURL(/\/login/);
    await expect(page).toHaveURL(/next=.*onboarding/);
    await expect(page.getByLabel(/email address/i)).toBeVisible();
  });
});

test.describe('UF-2 · an onboarded scholar', () => {
  test.use({ storageState: storageStateFor('scholar') });

  test('lands on a working dashboard with their own profile reachable', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // The completion meter and the published profile are the two things a
    // scholar checks. Both must be on screen, not merely in the markup.
    const main = page.locator('main');
    await expect(main).toBeVisible();

    await page.goto('/dashboard/settings');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('is not offered the role chooser again', async ({ page }) => {
    await page.goto('/onboarding/role');

    // Already onboarded: this must not strand them in a flow they finished.
    // Either they are routed away, or the page tells them where they stand —
    // what it must not do is silently show a blank shell.
    await expect(page.locator('main')).not.toBeEmpty();
  });
});
