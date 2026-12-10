import { expect, test, type Browser, type Page } from '@playwright/test';

import {
  clearRateLimits,
  deleteEnquiries,
  deleteRequests,
  releaseEnquiryLimits,
} from './support/db';
import { LISTED_SCHOLAR, runMarker, storageStateFor } from './support/roles';

/**
 * The requests board, end to end: a seeker posts a need, a scholar replies, the
 * seeker decides — and hires through an enquiry.
 *
 * For a long time no spec drove this rail at all; `08-site-health` only checked
 * that its pages rendered. A hand-driven pass then found, all at once:
 *
 *   - **Undo on a shortlist declined the scholar**, who was told "Not selected
 *     this time" for a click the seeker had taken back;
 *   - **there was no way to hire** from a reply, so a match made here could
 *     never become a booking and contact details could never be exchanged;
 *   - the request form **promised addresses were removed** when nothing removes
 *     them, and an application thread promised details would be shared "once the
 *     enquiry is accepted" when there is no enquiry.
 *
 * One serial journey rather than independent tests, because each step is the
 * precondition of the next and the rail has no fixtures of its own. Everything
 * it creates carries the run marker and is deleted afterwards.
 */

test.describe.configure({ mode: 'serial' });

const marker = runMarker('board');
const title = `Hifz revision for an adult ${marker}`;
let requestId = '';

async function contextFor(browser: Browser, role: 'seeker' | 'scholar'): Promise<Page> {
  const context = await browser.newContext({ storageState: storageStateFor(role) });
  return context.newPage();
}

test.beforeAll(async () => {
  await clearRateLimits('request:create');
  await clearRateLimits('request:apply');
  await clearRateLimits('request:decide');
});

test.afterAll(async () => {
  await deleteEnquiries(marker);
  await deleteRequests(marker);
});

test('a seeker posts a request, told plainly what is and is not removed', async ({ browser }) => {
  const page = await contextFor(browser, 'seeker');

  await page.goto('/dashboard/my-requests/new');
  const submit = page.getByRole('button', { name: 'Post request' });
  await expect(submit).toBeVisible();

  // The promise this used to make — "phone number and address … are removed
  // automatically" — was false for the address.
  const hint = page.getByText(/leave out your address yourself/i).filter({ visible: true });
  await expect(hint).toBeVisible();
  await expect(page.getByText(/phone number and address — they are removed/i)).toHaveCount(0);

  await page.getByLabel('What are you looking for?').fill(title);
  // The inputs are visually hidden inside card labels; click the card, as a person does.
  // `visible: true` throughout this file: right after a load, React's streaming
  // copy of the page can still sit in its hidden staging container, and an
  // unfiltered locator resolves to both.
  await page
    .locator('label')
    .filter({ hasText: /^Hifz$/, visible: true })
    .click();
  await page
    .locator('label')
    .filter({ hasText: /^Myself/, visible: true })
    .click();
  await page
    .locator('label')
    .filter({ hasText: /^Online/, visible: true })
    .click();
  await page.getByLabel('Anything else?').fill('I am free most evenings. Call me on 9876543210.');
  await submit.click();

  await expect(page).toHaveURL(/\/dashboard\/my-requests\/[0-9a-f-]{36}$/, { timeout: 20_000 });
  requestId = new URL(page.url()).pathname.split('/').pop()!;

  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(page.getByText('[contact hidden]').filter({ visible: true })).toBeVisible();
  // Visible only: the seeker's own unsent textarea on `/new` stays mounted in a
  // hidden Activity (display:none) for back-navigation and still holds what they
  // typed. That is their own browser, not the stored request.
  await expect(page.getByText('9876543210').filter({ visible: true })).toHaveCount(0);

  await page.context().close();
});

test('a scholar replies, and is told the truth about what was removed', async ({ browser }) => {
  expect(requestId, 'the previous step did not create a request').not.toBe('');
  const page = await contextFor(browser, 'scholar');

  await page.goto(`/dashboard/opportunities/${requestId}`);
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();

  // Not "released only if a booking is accepted": the trigger overwrites the
  // pitch, so what was typed is gone for good.
  await expect(page.getByText(/released only/i)).toHaveCount(0);

  await page
    .getByLabel('Your reply')
    .fill(`I have taught Hifz revision for eight years. WhatsApp +91 98765 43210. ${marker}`);
  await page.getByRole('button', { name: 'Send reply' }).click();

  await expect(page).toHaveURL(/\/dashboard\/applications/, { timeout: 20_000 });
  const card = page.locator('li, article').filter({ hasText: marker, visible: true }).first();
  await expect(card).toBeVisible();
  await expect(card.getByText('[contact hidden]')).toBeVisible();
  await expect(card.getByText(/released only/i)).toHaveCount(0);

  await page.context().close();
});

test('Undo on a shortlist puts the reply back, and never tells the scholar "not selected"', async ({
  browser,
}) => {
  const seeker = await contextFor(browser, 'seeker');
  await seeker.goto(`/dashboard/my-requests/${requestId}`);

  const reply = seeker
    .locator('li')
    .filter({ hasText: LISTED_SCHOLAR.name, visible: true })
    .first();
  await expect(reply).toBeVisible();

  await reply.getByRole('button', { name: 'Shortlist' }).click();
  await expect(reply.getByRole('button', { name: 'Undo' })).toBeVisible();

  await reply.getByRole('button', { name: 'Undo' }).click();

  // Back where it was before the shortlist — not "Not selected", which is what
  // Undo used to produce.
  await expect(reply.getByRole('button', { name: 'Shortlist' })).toBeVisible();
  await expect(reply.getByRole('button', { name: 'Not for us' })).toBeVisible();
  await expect(reply.getByText('Not selected')).toHaveCount(0);

  await seeker.reload();
  await expect(
    seeker
      .locator('li')
      .filter({ hasText: LISTED_SCHOLAR.name, visible: true })
      .first()
      .getByRole('button', { name: 'Shortlist' }),
  ).toBeVisible();
  await seeker.context().close();

  // The scholar's side: still "Sent", and no rejection in their inbox. Inside the
  // coalescing window the unread "You were shortlisted" is withdrawn too, so the
  // net message for a click taken back is nothing at all.
  const scholar = await contextFor(browser, 'scholar');
  await scholar.goto('/dashboard/applications');
  const mine = scholar.locator('li, article').filter({ hasText: marker, visible: true }).first();
  await expect(mine.getByText('Sent', { exact: true }).first()).toBeVisible();
  await expect(mine.getByText('Not selected')).toHaveCount(0);

  await scholar.goto('/dashboard/notifications');
  await expect(scholar.getByRole('heading', { level: 1 })).toBeVisible();
  const aboutThis = scholar.locator('li, article').filter({ hasText: marker });
  await expect(aboutThis.filter({ hasText: /not selected/i })).toHaveCount(0);
  await expect(aboutThis.filter({ hasText: /shortlisted/i })).toHaveCount(0);
  await scholar.context().close();
});

test('the application thread does not promise an enquiry that does not exist', async ({
  browser,
}) => {
  const page = await contextFor(browser, 'scholar');
  await page.goto('/dashboard/applications');

  const card = page.locator('li, article').filter({ hasText: marker, visible: true }).first();
  await card.getByRole('link', { name: /^message/i }).click();
  await expect(page).toHaveURL(/\/dashboard\/messages\/[0-9a-f-]{36}$/);

  const composer = page.locator('textarea[aria-label="Your message"]:visible');
  await expect(composer).toBeEditable();
  await composer.fill('Salaam — my number is 9123456789 if easier.');
  await page.getByRole('button', { name: 'Send' }).click();

  await expect(
    page.getByText(/stay hidden in this conversation/i).filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByText(/once the enquiry is accepted/i)).toHaveCount(0);

  await page.context().close();
});

test('a seeker hires from a reply through an enquiry, pre-filled from the request', async ({
  browser,
}) => {
  await releaseEnquiryLimits();
  const page = await contextFor(browser, 'seeker');

  await page.goto(`/dashboard/my-requests/${requestId}`);
  const reply = page.locator('li').filter({ hasText: LISTED_SCHOLAR.name, visible: true }).first();
  const hire = reply.getByRole('link', { name: 'Send enquiry' });
  await expect(hire).toBeVisible();
  await hire.click();

  // The existing door: the scholar's own profile and enquiry form.
  await expect(page).toHaveURL(new RegExp(`/scholars/${LISTED_SCHOLAR.slug}#enquire$`));
  await expect(page.getByRole('heading', { level: 1, name: LISTED_SCHOLAR.name })).toBeVisible();

  // Pre-filled, after hydration, from the session draft: the service this request
  // asked for that the scholar offers, and a message the scholar can place.
  const message = page.getByLabel(/your message/i);
  await expect(message).toHaveValue(new RegExp(marker));
  await expect(message).toHaveValue(/RQ-/);
  await expect(page.getByLabel(/what do you need\?/i).locator('option:checked')).toHaveText(
    /hifz/i,
  );
  await expect(page.getByLabel('Format')).toHaveValue('online');

  await page.getByRole('button', { name: /send enquiry/i }).click();
  await expect(page.getByText(/your enquiry is on its way/i).filter({ visible: true })).toBeVisible(
    {
      timeout: 20_000,
    },
  );

  await page.context().close();
});
