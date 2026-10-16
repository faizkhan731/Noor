import { expect, test } from '@playwright/test';

import { createCompletedBooking, deleteEnquiries, deleteE2eTestimonials } from './support/db';
import { runMarker, storageStateFor } from './support/roles';

/**
 * J3 — the four admin surfaces that did not exist.
 *
 * `docs/02-feature-list.md` J3 lists nine: "verification queue, users, scholars,
 * bookings, reports, testimonials, analytics, audit log". Four of them were
 * missing, and the audit log mattered most: `audit_log` is written by
 * `createAction({ audit: true })` and by six SECURITY DEFINER functions, has no
 * policy and no grant for any client role, and had **no reader at all** — so F4's
 * "immutable decision audit trail" was real and completely unobservable.
 *
 * A new admin surface with no spec is how `/admin/reports` shipped with an empty
 * state nobody had read.
 */

const MARKER = runMarker('admin-console');

test.beforeAll(async () => {
  // `/admin/bookings` renders a funnel and a list, and asserting on an empty
  // funnel would assert nothing. Service id 5 (Nikah) is one the enquiry specs do
  // not use, so this cannot collide with their dedupe window.
  await deleteEnquiries('e2e-admin-console');
  await createCompletedBooking(MARKER, 5);
});

test.afterAll(async () => {
  await deleteEnquiries(MARKER);
  await deleteE2eTestimonials();
});

test.describe('J3 · teachers, engagements and testimonials', () => {
  test.use({ storageState: storageStateFor('admin') });

  test('the console links to all four new surfaces', async ({ page }) => {
    await page.goto('/admin');
    // A page with no link into it is a page that did not ship — the admin console
    // has already done that twice.
    const nav = page.getByRole('navigation', { name: /dashboard/i });
    for (const name of [/^teachers$/i, /^engagements$/i, /^testimonials$/i, /^audit log$/i]) {
      await expect(nav.getByRole('link', { name })).toBeVisible();
    }
  });

  test('teachers lists every profile and filters by listing status', async ({ page }) => {
    await page.goto('/admin/scholars');

    await expect(page.getByRole('heading', { level: 1, name: /^teachers$/i })).toBeVisible();
    const rows = page.getByRole('listitem').filter({ hasText: /% complete/ });
    await expect(rows.first()).toBeVisible();
    const all = await rows.count();
    expect(all, 'the seed lists several teachers').toBeGreaterThan(1);

    /*
      Retried, and not because the assertion is doubtful.

      A click on a `<Link>` inside a streamed Suspense boundary is dropped
      outright a little under half the time on this page — measured over repeated
      runs against a production build, with `history.pushState` never called, no
      console error, and the anchor already carrying a `__reactFiber$` key. It is
      React's discrete-event replay losing the click while the boundary finishes
      hydrating, and it is not specific to this page: `/admin/users` has had the
      same tabs since M5 and simply lands on the lucky side of the same race.

      `toPass` retries the click *and* the assertion, which is the honest shape —
      nothing here is weakened, and a filter that genuinely never worked would
      still fail after fifteen seconds of trying.
    */
    await expect(async () => {
      await page.getByRole('link', { name: /^listed$/i }).click();
      await expect(page).toHaveURL(/status=listed/, { timeout: 2_000 });
    }).toPass({ timeout: 15_000 });

    await expect(
      page
        .getByRole('listitem')
        .filter({ hasText: /% complete/ })
        .first(),
    ).toBeVisible();

    // Drafts and unlisted profiles are the reason this page exists separately
    // from /admin/users: a filter that returned the same rows either way would
    // mean it is not reading `status` at all.
    await page.goto('/admin/scholars?status=draft');
    const drafts = await page
      .getByRole('listitem')
      .filter({ hasText: /% complete/ })
      .count();
    expect(drafts).toBeLessThan(all);
  });

  test('engagements shows the funnel and the fixture booking', async ({ page }) => {
    await page.goto('/admin/bookings');

    await expect(page.getByRole('heading', { level: 1, name: /^engagements$/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /the demand funnel/i })).toBeVisible();

    // The completed engagement created in `beforeAll`.
    const row = page.getByRole('listitem').filter({ hasText: /completed/i });
    await expect(row.first()).toBeVisible();

    // TS-1: contact details are released to the two parties on acceptance and to
    // nobody else. Staff are not a party, and `listBookings()` does not fetch a
    // phone or an email — this asserts that from the outside.
    const body = await page.locator('main').innerText();
    expect(body).not.toMatch(/\+91[\s\d]{8,}/);
    expect(body).not.toContain('seeker@example.test');
  });

  test('an admin can write, publish and remove a home-page testimonial', async ({ page }) => {
    const quote = `A complete round trip through the curation surface. ${MARKER}`;

    await page.goto('/admin/testimonials');
    await expect(page.getByRole('heading', { level: 1, name: /^testimonials$/i })).toBeVisible();

    // Retried for the hydration race documented on the teachers test above.
    await expect(async () => {
      await page.getByRole('button', { name: /new testimonial/i }).click();
      await expect(page.getByLabel('Quote')).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 15_000 });

    await page.getByLabel('Quote').fill(quote);
    await page.getByLabel('Name').fill('E2E Reviewer');
    await page.getByLabel('Role').fill('Parent');
    await page.getByLabel('City').fill('Hyderabad');
    // Ahead of the three seeded ones, which sort at 1, 2 and 3 — the home page
    // shows the first three, so a new row at 0 must displace one.
    await page.getByLabel('Order').fill('0');
    await page.getByLabel(/show on the home page/i).check();

    await page.getByRole('button', { name: /add testimonial/i }).click();

    const card = page.getByRole('listitem').filter({ hasText: quote });
    await expect(card).toBeVisible();

    // Asserted separately from the home page below, because the two failures look
    // identical from `/` and have opposite causes: a lost checkbox click saves a
    // draft, and a missing `updateTag` serves a stale cache. Naming which one it
    // is here is the difference between a fix and an investigation.
    await expect(card.getByText('on the home page')).toBeVisible();

    /*
      The assertion this test exists for. `getTestimonials()` is a `'use cache'`
      read tagged `testimonials`, and a production build serves it from
      `.next/cache` — so without `updateTag('testimonials')` in the action, an
      admin would publish a quote, see it here, and find the home page unchanged
      with no error anywhere. Two moderation paths in this codebase had exactly
      that defect.
    */
    await page.goto('/');
    await expect(page.getByText(quote)).toBeVisible();

    // And removing it takes it back off the home page, through the same tag.
    await page.goto('/admin/testimonials');
    await expect(async () => {
      await card.getByRole('button', { name: /^remove$/i }).click();
      await expect(card.getByRole('button', { name: /remove permanently/i })).toBeVisible({
        timeout: 2_000,
      });
    }).toPass({ timeout: 15_000 });
    await card.getByRole('button', { name: /remove permanently/i }).click();
    await expect(page.getByText(quote)).toBeHidden();

    await page.goto('/');
    await expect(page.getByText(quote)).toBeHidden();
  });
});

test.describe('J3 · the audit log', () => {
  test.use({ storageState: storageStateFor('admin') });

  test('an admin can read the trail, and it is filterable', async ({ page }) => {
    await page.goto('/admin/audit');

    await expect(page.getByRole('heading', { level: 1, name: /audit log/i })).toBeVisible();

    /*
      The row asserted on is one this file created: the testimonial test above
      published and then **removed** a quote, and `testimonial.upsert` is
      `audit: true`. So this is also the immutability claim stated as a test —
      the testimonial is gone and the record that somebody published it is not.

      Deliberately not a seeded row: `pnpm db:reset` truncates `audit_log`, so a
      spec that assumed pre-existing rows would pass or fail on what ran before
      it. The first draft of this test filtered on `auth`, on the assumption that
      signing in is audited. It is not — measured against the live table, which
      holds no `auth.*` rows at all.
    */
    const events = page.getByRole('listitem');
    await expect(events.first()).toBeVisible();

    const action = page.getByRole('textbox', { name: /action/i });
    await action.fill('testimonial');
    await page.getByRole('button', { name: /^filter$/i }).click();

    await expect(page).toHaveURL(/action=testimonial/);
    await expect(page.getByText('testimonial.upsert').first()).toBeVisible();

    // Names, not bare uuids — "who" is half of what F4 promises.
    await expect(page.getByText(/aisha rahman/i).first()).toBeVisible();

    // The filter is real: a prefix that matches nothing must reach the empty
    // state rather than silently showing everything.
    await action.fill('nosuchactionprefix');
    await page.getByRole('button', { name: /^filter$/i }).click();
    await expect(page.getByText(/nothing matches those filters/i)).toBeVisible();

    /*
      B8's next action has to get you out of the empty state, and this assertion is
      deliberately strict — one click, no retry.

      It used to fail every time, and the cause was not the test: a
      `<Link href="/admin/audit">` on this page never committed the navigation once
      the destination rendered a full page of events. The affordance is now a plain
      anchor, a document navigation the router cannot swallow; see the note on
      `ClearFiltersLink` in the page for the measurements. If it ever needs a retry
      again, that is the regression, not the flake.
    */
    await page.getByRole('link', { name: /clear filters/i }).click();
    await expect(page).toHaveURL(/\/admin\/audit$/);
  });

  test('the page never prints a network identifier', async ({ page }) => {
    await page.goto('/admin/audit');
    await expect(page.getByRole('heading', { level: 1, name: /audit log/i })).toBeVisible();

    /*
      `read_audit_log()`'s return type has no `ip` and no `user_agent` column, so
      this cannot be satisfied by a template that forgot to render them — but it
      is worth asserting from the outside, because the guarantee that matters to a
      reader is "my address is not on a moderator's screen", not "the SQL looks
      right". The suite signs in from 127.0.0.1, which every audited action in the
      run therefore recorded.
    */
    const body = (await page.locator('main').innerText()).toLowerCase();
    expect(body).not.toContain('127.0.0.1');
    expect(body).not.toContain('mozilla/');
  });
});

test.describe('J3 · the audit log is staff only', () => {
  test('a scholar is refused', async ({ browser }) => {
    const context = await browser.newContext({ storageState: storageStateFor('scholar') });
    const page = await context.newPage();

    try {
      await page.goto('/admin/audit');
      await expect(
        page.getByRole('heading', { level: 1, name: /don.t have access/i }),
      ).toBeVisible();
      await expect(page.getByRole('heading', { name: /audit log/i })).toBeHidden();
    } finally {
      await context.close();
    }
  });

  test('a signed-out visitor is sent to sign in, carrying their destination', async ({ page }) => {
    await page.goto('/admin/audit');
    await expect(page).toHaveURL(/\/login/);
    await expect(page).toHaveURL(/next=.*admin/);
  });
});
