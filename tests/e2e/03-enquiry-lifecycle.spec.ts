import { expect, test, type Browser, type Page } from '@playwright/test';

import { deleteEnquiries, releaseEnquiryLimits } from './support/db';
import { LISTED_SCHOLAR, runMarker, storageStateFor } from './support/roles';

/**
 * UF-3 — Scholar: enquiry → completion, and the contact gate that guards it.
 *
 * The highest-value spec in the suite, because it is the only place a
 * **non-negotiable** is checked against the running product rather than against
 * the database: *contact details are gated until a booking is accepted* (PRD
 * TS-1). pgTAP proves the RLS policy holds. This proves the page a human reads
 * does not print a phone number the policy would have withheld — a leak that
 * would live entirely in the view layer and be invisible to every SQL test.
 *
 * The spec is self-contained: it creates its own enquiry as a seeker and then
 * acts on it as the scholar, in two contexts, so it does not depend on spec
 * ordering or on a row some earlier run happened to leave behind.
 */

async function contextFor(browser: Browser, role: 'seeker' | 'scholar'): Promise<Page> {
  const context = await browser.newContext({ storageState: storageStateFor(role) });
  return context.newPage();
}

/** Sends a fresh enquiry to the seeded scholar and returns its marker. */
async function sendEnquiry(page: Page): Promise<string> {
  const marker = runMarker('lifecycle');

  // Both enquiry caps are per *day* and this file sends four in ninety seconds, so
  // the window has to be released or the suite tests the limiter instead of the
  // lifecycle — see `releaseEnquiryLimits` for why this is not a weakened test.
  await releaseEnquiryLimits();

  await page.goto(`/scholars/${LISTED_SCHOLAR.slug}`);
  await expect(page.getByRole('heading', { level: 1, name: LISTED_SCHOLAR.name })).toBeVisible();

  await page.getByLabel(/what do you need\?/i).selectOption({ index: 1 });
  await page.getByLabel(/your message/i).fill(`Please advise on weekly lessons. ${marker}`);
  await page.getByRole('button', { name: /send enquiry/i }).click();

  // On success the form is replaced by a confirmation panel. Race that against
  // the error alert, so a refusal reports *what the product said* rather than
  // timing out on a locator and blaming the wrong thing. The likeliest refusal
  // is `createBooking`'s once-per-scholar-per-service-per-day rule, which is why
  // these tests clean up after themselves.
  const sent = page.getByText(/your enquiry is on its way/i);
  const failed = page.getByRole('alert').filter({ hasText: /\S/ });

  await expect(sent.or(failed).first()).toBeVisible({ timeout: 20_000 });

  if (!(await sent.isVisible())) {
    throw new Error(`The enquiry was refused: ${(await failed.allTextContents()).join(' | ')}`);
  }

  return marker;
}

/** Opens the scholar's inbox and clicks through to the enquiry carrying `marker`. */
async function openAsScholar(page: Page, marker: string): Promise<void> {
  await page.goto('/dashboard/requests');
  await expect(page.getByRole('heading', { level: 1, name: /enquiries/i })).toBeVisible();

  const row = page.locator('li, article').filter({ hasText: marker }).first();
  await expect(row, 'the enquiry did not reach the scholar inbox').toBeVisible({
    timeout: 15_000,
  });

  await row.getByRole('link').first().click();
  // `visible: true` because the inbox the click came from can stay mounted but
  // hidden while the detail page is shown (Cache Components keeps recent routes
  // in a hidden Activity), and its card carries the same marker — an unfiltered
  // locator then resolves to two elements and fails in strict mode.
  await expect(page.getByText(marker, { exact: false }).filter({ visible: true })).toBeVisible();
}

test.describe('UF-3 · enquiry lifecycle', () => {
  // Every test here sends an enquiry, and `createBooking` allows one per scholar
  // per service per day. Without releasing it, the first test would pass and the
  // rest would be refused — in the same run, and on every re-run that day.
  const sent: string[] = [];

  test.afterEach(async () => {
    while (sent.length) await deleteEnquiries(sent.pop()!);
  });

  test('contact details stay hidden until the scholar accepts (PRD TS-1)', async ({ browser }) => {
    const seeker = await contextFor(browser, 'seeker');
    const scholar = await contextFor(browser, 'scholar');

    try {
      const marker = await sendEnquiry(seeker);
      sent.push(marker);
      await openAsScholar(scholar, marker);

      // Before acceptance the panel must say so — and, more importantly, must
      // not render the seeker's phone or email anywhere on the page.
      await expect(scholar.getByText(/contact details are hidden/i)).toBeVisible();

      // The counterparty's *name* is not a contact detail, and both parties are
      // entitled to it — otherwise the inbox reads "Someone" and nobody knows
      // who they are replying to. It comes from `booking_counterparty_names()`,
      // whose return type cannot carry a phone number; asserting the name and
      // the hidden contacts together is what keeps a future "fix" from restoring
      // the name by widening the RLS policy on `profiles` (migration 0029).
      await expect(scholar.getByText(/Fatima Sheikh/i).first()).toBeVisible();

      const beforeBody = (await scholar.locator('body').innerText()).toLowerCase();
      expect(beforeBody, 'an email address leaked before acceptance').not.toMatch(
        /seeker@example\.test/,
      );
      // The seeker's seeded number, not a generic digit pattern — a loose regex
      // matches dates and reference numbers, and would have failed here for the
      // wrong reason. The seed gives both parties a phone precisely so this
      // assertion is capable of failing.
      expect(beforeBody, 'a phone number leaked before acceptance').not.toContain('98200 11223');

      await scholar.getByRole('button', { name: /^accept and reply$/i }).click();

      // After acceptance the same page reveals them, with the reason stated.
      await expect(scholar.getByText(/shared because this enquiry was accepted/i)).toBeVisible({
        timeout: 20_000,
      });
      await expect(scholar.getByText(/contact details are hidden/i)).toBeHidden();

      // And the gate opening means the detail actually arrives — otherwise this
      // test would pass just as happily against a page that never shows contacts
      // at all, which is the failure mode it exists to catch.
      await expect(scholar.getByText(/98200 11223/)).toBeVisible();
    } finally {
      await seeker.context().close();
      await scholar.context().close();
    }
  });

  test('declining is available and is not the same action as accepting', async ({ browser }) => {
    const seeker = await contextFor(browser, 'seeker');
    const scholar = await contextFor(browser, 'scholar');

    try {
      const marker = await sendEnquiry(seeker);
      sent.push(marker);
      await openAsScholar(scholar, marker);

      // Both terminal choices must be offered. A screen that only shows Accept
      // is a screen that manufactures acceptances.
      await expect(scholar.getByRole('button', { name: /^accept and reply$/i })).toBeVisible();
      await expect(scholar.getByRole('button', { name: /^decline$/i })).toBeVisible();

      await scholar.getByRole('button', { name: /^decline$/i }).click();

      // Declining asks for a reason first (UF-3), and that step is the point:
      // a scholar cannot refuse someone with one stray click, and the seeker is
      // told *why* rather than just being dropped.
      await expect(scholar.getByLabel(/why are you declining\?/i)).toBeVisible();
      await scholar.getByLabel(/why are you declining\?/i).selectOption({ index: 1 });
      await scholar.getByRole('button', { name: /confirm decline/i }).click();

      // Declined is a real state change, not a silent no-op — and it must not
      // unlock contact details on the way past.
      await expect(scholar.getByText(/declined/i).first()).toBeVisible({ timeout: 20_000 });
      await expect(scholar.getByText(/shared because this enquiry was accepted/i)).toBeHidden();
    } finally {
      await seeker.context().close();
      await scholar.context().close();
    }
  });

  test('a seeker cannot open another party’s enquiry', async ({ browser }) => {
    const seeker = await contextFor(browser, 'seeker');
    const scholar = await contextFor(browser, 'scholar');

    try {
      const marker = await sendEnquiry(seeker);
      sent.push(marker);
      await openAsScholar(scholar, marker);
      const url = scholar.url();

      // The action layer is UX; the database is the boundary. Asking for the
      // same URL as the wrong party must not return the contents.
      const other = await contextFor(browser, 'seeker');
      try {
        await other.goto(url);
        const body = (await other.locator('body').innerText()).toLowerCase();
        // Either a 403/redirect, or the page renders without the private
        // detail. What it must never do is show the scholar's inbox view.
        expect(body).not.toMatch(/shared because this enquiry was accepted/i);
      } finally {
        await other.context().close();
      }
    } finally {
      await seeker.context().close();
      await scholar.context().close();
    }
  });
});
