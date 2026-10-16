import { expect, test } from '@playwright/test';

import { PENDING_VERIFICATION, storageStateFor } from './support/roles';

/**
 * UF-4 — Admin: verification adjudication.
 *
 * Verification is the product's whole claim. A badge that can be issued by
 * clicking one button without reading anything is worse than no badge, because
 * it launders an unchecked profile into a trusted one.
 *
 * So the assertion that matters here is not "Approve works" — it is that
 * **Approve is gated behind the checklist**, and that the queue is reachable
 * only by an admin. The approval itself is deliberately not driven to
 * completion: it is an irreversible, audited state change on a seeded account,
 * and a suite that issued a verification badge on every run would either fail
 * the second time or quietly corrupt the fixture every other spec reads.
 */

test.describe('UF-4 · verification queue', () => {
  test.use({ storageState: storageStateFor('admin') });

  test('an admin reaches the queue and sees it render', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.getByRole('heading', { level: 1, name: /admin/i })).toBeVisible();

    await page.goto('/admin/verification');
    await expect(
      page.getByRole('heading', { level: 1, name: /verification queue/i }),
    ).toBeVisible();

    // The queue is the working surface: either it lists requests or it says it
    // is empty. A blank panel means the boundary never resolved.
    await expect(page.locator('main')).not.toBeEmpty();
  });

  /**
   * The single most important assertion in the suite, and until the seed grew a
   * pending request it had **never executed**: the old body called
   * `test.skip(true, …)` when the queue was empty, which it always was, so the
   * product's central trust claim went unchecked on every run and said so only in
   * a line nobody reads. There is now a seeded request, so an empty queue means
   * the fixture is broken — which is a failure, not a reason to pass.
   */
  test('Approve is locked until the checks are worked through', async ({ page }) => {
    await page.goto('/admin/verification');

    const queued = page.getByRole('link', { name: PENDING_VERIFICATION.name });
    await expect(
      queued,
      `The verification queue does not contain ${PENDING_VERIFICATION.name}. ` +
        'supabase/seed.sql must leave exactly one pending verification_requests row — ' +
        'run `pnpm db:reset`. This spec used to skip here, which hid the gate for four ' +
        'milestones; it fails instead.',
    ).toBeVisible();

    await queued.click();

    await expect(page.getByRole('heading', { name: /before you decide/i })).toBeVisible();

    // The evidence has to be there, or "worked through the checklist" is a
    // reviewer ticking boxes about documents that do not exist.
    await expect(page.getByRole('heading', { name: /^documents$/i })).toBeVisible();
    await expect(page.getByText(/this request cannot be approved/i)).toBeHidden();

    const approve = page.getByRole('button', { name: /^approve$/i });
    const hint = page.getByText(/work through the checks above to enable approve/i);

    // The gate itself. If this ever passes with Approve enabled on arrival, the
    // checklist has become decoration.
    await expect(approve).toBeVisible();
    await expect(approve).toBeDisabled();
    await expect(hint).toBeVisible();

    const checks = page.getByRole('checkbox');
    const total = await checks.count();
    // Two is the minimum for "all but one" to mean anything. If the checklist is
    // ever cut to a single box, that is a weakening of the gate and this says so.
    expect(total, 'the pre-decision checklist has fewer than two checks').toBeGreaterThanOrEqual(2);

    // Partway through is still not through. This is also what proves the panel is
    // genuinely interactive rather than merely rendered — a production Suspense
    // boundary can paint its contents and stay inert, in which case a disabled
    // Approve button asserts nothing at all.
    for (let i = 0; i < total - 1; i += 1) await checks.nth(i).check();
    for (let i = 0; i < total - 1; i += 1) await expect(checks.nth(i)).toBeChecked();
    await expect(approve).toBeDisabled();
    await expect(hint).toBeVisible();

    // The last one opens it — and the gate has to open, or reviewers would have
    // no way to approve anybody and the queue would be a dead end.
    await checks.nth(total - 1).check();
    await expect(approve).toBeEnabled();
    await expect(hint).toBeHidden();

    // Deliberately not clicked. Approval is an irreversible, audited state change
    // on a shared fixture: driving it would issue a real badge, empty the queue
    // for every later run, and make this spec pass once and fail forever after.

    // Rejection is not gated the same way, and should not be: refusing a
    // document needs no checklist, and making it hard to reject biases the
    // queue toward approval.
    await expect(page.getByRole('button', { name: /^reject$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /^reject$/i })).toBeEnabled();
  });
});

test.describe('UF-4 · the queue is not open to everyone', () => {
  test('a scholar is refused the admin area', async ({ browser }) => {
    const context = await browser.newContext({ storageState: storageStateFor('scholar') });
    const page = await context.newPage();

    try {
      await page.goto('/admin/verification');

      // Refused with a page that explains itself — never a blank redirect loop
      // (UF-5), and never the queue.
      await expect(
        page.getByRole('heading', { level: 1, name: /don.t have access/i }),
      ).toBeVisible();
      await expect(page.getByRole('heading', { name: /verification queue/i })).toBeHidden();
    } finally {
      await context.close();
    }
  });

  test('a signed-out visitor is sent to sign in, carrying their destination', async ({ page }) => {
    await page.goto('/admin/verification');

    await expect(page).toHaveURL(/\/login/);
    await expect(page).toHaveURL(/next=.*admin/);
  });
});
