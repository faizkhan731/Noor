import { expect, test } from '@playwright/test';

import { deleteE2eCities } from './support/db';
import { runMarker, storageStateFor } from './support/roles';

/**
 * J3 · `/admin/cities` — the last console surface, and the only one that writes to
 * the **public** site.
 *
 * Before migration 0038 `cities` was service-role-only: every city came from
 * `supabase/seed.sql`, and adding one meant writing a migration. Since M10 each
 * active city is a set of public pages, so what has to be tested is not "the form
 * saves a row" but "the row reaches the SEO surface, and stops reaching it when the
 * city is taken down".
 *
 * The round trip below deliberately loads the public page **before** the city
 * exists. That is not padding — it fills the `city:<slug>` cache with a negative
 * result, so the assertion after creation proves the write invalidated the tag
 * rather than merely proving there was nothing cached yet. Both directions are
 * checked, because a cache invalidation that works on create and not on take-down
 * would leave a page live at an address the administrator believes is gone.
 */

const MARKER = runMarker('cities');
/** `runMarker` yields `e2e-cities-<run>-<ms>`, which satisfies the slug CHECK. */
const SLUG = MARKER.slice(0, 60);
const NAME = 'Bareilly E2E';
const CITY_PATH = `/india/uttar-pradesh/${SLUG}`;

/**
 * The form's own error, not any `role="alert"` on the page.
 *
 * Next renders `<div role="alert" id="__next-route-announcer__">` into every
 * document, so a bare `getByRole('alert')` is a strict-mode violation on every route
 * in the product — and worse, the announcer is usually empty, so a `toContainText`
 * against it would fail with "unexpected value ''" and read as a missing error
 * message rather than as a bad locator.
 */
function formAlert(page: import('@playwright/test').Page) {
  return page.locator('form p[role="alert"]');
}

/**
 * Click once, and only click again if the affordance is still there.
 *
 * `toPass(() => { click(); assert(); })` looks like the right shape and is not, for a
 * control that replaces itself: once the click lands, the button it clicked no longer
 * exists, so the next iteration fails on the *click* rather than reaching the
 * assertion — and a mid-flight document navigation (the `useResilientRefresh`
 * fallback, ADR-005) invalidates the handles as well. The loop then reports "element
 * not found" for something that had already worked.
 *
 * The `count()` guard makes it converge: the click is re-issued only while the button
 * is present, which is exactly the hydration race worth retrying, and the assertion is
 * given longer than the product's own 6-second post-mutation refresh deadline. Giving
 * a control less time than its guard is designed to take is a test bug, and it is the
 * one that failed this spec in a full-suite run after passing twice in isolation.
 */
async function clickUntil(
  trigger: import('@playwright/test').Locator,
  settled: import('@playwright/test').Locator,
) {
  await expect(trigger).toBeVisible();
  await expect(async () => {
    if ((await trigger.count()) > 0) {
      await trigger.click({ timeout: 5_000 }).catch(() => {});
    }
    // 12s: the resilient refresh gives up at 6s and finishes as a document load.
    await expect(settled).toBeVisible({ timeout: 12_000 });
  }).toPass({ timeout: 45_000 });
}

/*
  Cleaned up at both ends, not only after.

  A run that is interrupted between creating a city and `afterAll` leaves the row
  behind, and the next run's `filter({ hasText: NAME })` then matches **two**
  list items — a strict-mode violation that reads as a broken locator rather than
  as a dirty fixture. The suite already learned this with enquiries and
  testimonials.
*/
test.beforeAll(async () => {
  await deleteE2eCities();
});

test.afterAll(async () => {
  // The service role is the only thing that can delete a city — 0038 grants no
  // DELETE to any client role, on purpose. A leaked active city would appear in the
  // "other cities" mesh on every real city page.
  await deleteE2eCities();
});

test.describe('the city tree is administrable', () => {
  test.use({ storageState: storageStateFor('admin') });

  test('the console links to cities', async ({ page }) => {
    await page.goto('/admin');
    // A page with no link into it is a page that did not ship. This console has
    // done that twice.
    const nav = page.getByRole('navigation', { name: /dashboard/i });
    await expect(nav.getByRole('link', { name: /^cities$/i })).toBeVisible();
  });

  test('a new city gets a public page, and loses it again when taken down', async ({ page }) => {
    /* ── 1. The page does not exist yet, and saying so populates the cache ──── */
    await page.goto(CITY_PATH);
    await expect(page.getByRole('heading', { name: /we do not have that city/i })).toBeVisible();
    // A public 404-equivalent on this route is a 200 carrying `noindex` — see
    // `shared/feedback/not-found-state.tsx` for the measurement behind that.
    expect(
      await page.evaluate(
        () => document.querySelector('meta[name="robots"]')?.getAttribute('content') ?? null,
      ),
    ).toMatch(/noindex/);

    /* ── 2. Create it ─────────────────────────────────────────────────────────── */
    await page.goto('/admin/cities');
    await expect(page.getByRole('heading', { level: 1, name: /^cities$/i })).toBeVisible();

    // Retried for the hydration race documented in `09-admin-console.spec.ts`: a
    // click inside a streamed boundary is occasionally dropped while the boundary
    // finishes hydrating. Retrying the click is not weakening anything — a button
    // that genuinely did nothing would still fail after fifteen seconds.
    await clickUntil(page.getByRole('button', { name: /new city/i }), page.getByLabel('City name'));

    await page.getByLabel('City name').fill(NAME);
    await page.getByLabel('State').selectOption({ label: 'Uttar Pradesh' });
    await page.getByLabel('Address').fill(SLUG);
    await page.getByLabel('Population').fill('903668');
    await page.getByLabel('Latitude').fill('28.367');
    await page.getByLabel('Longitude').fill('79.4304');
    await page.getByRole('button', { name: /add city/i }).click();

    // The saved row, read back from the database through `admin_list_cities()` —
    // which is also the only way the coordinates could be displayed at all, since
    // PostgREST returns a geography as an opaque string.
    const row = page.getByRole('listitem').filter({ hasText: NAME });
    await expect(row).toBeVisible({ timeout: 15_000 });
    await expect(row.getByText('live', { exact: true })).toBeVisible();
    await expect(row.getByText(/28\.367, 79\.430/)).toBeVisible();
    await expect(row.getByText(/^0 scholars$/)).toBeVisible();

    /* ── 3. The public page now exists ────────────────────────────────────────── */
    // Reloaded on retry rather than asserted once: ADR-006 measured `updateTag`
    // serving one stale response on a prerendered route, and while this leaf is
    // rendered on demand the retry costs nothing and would still fail if the tag
    // were never invalidated.
    await expect(async () => {
      await page.goto(CITY_PATH);
      await expect(
        page.getByRole('heading', { level: 1, name: new RegExp(`scholars in ${NAME}`, 'i') }),
      ).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 20_000 });

    // Honest about having no inventory rather than rendering an empty grid.
    await expect(page.getByText(/no scholars are listed in/i)).toBeVisible();

    /* ── 4. Take it off the site ───────────────────────────────────────────────── */
    await page.goto('/admin/cities');
    const liveRow = page.getByRole('listitem').filter({ hasText: NAME });
    /*
      Asserted on the *button* flipping to "Put on the site", not on the words "off
      the site" appearing: the button's own pre-click label is "Take off the site",
      so a text assertion there would have passed before the click ever landed.
    */
    await clickUntil(
      liveRow.getByRole('button', { name: /^take off the site$/i }),
      liveRow.getByRole('button', { name: /^put on the site$/i }),
    );

    /* ── 5. …and the public page is gone again ─────────────────────────────────── */
    await expect(async () => {
      await page.goto(CITY_PATH);
      await expect(page.getByRole('heading', { name: /we do not have that city/i })).toBeVisible({
        timeout: 3_000,
      });
    }).toPass({ timeout: 20_000 });
  });

  test('a slug already in use is refused, with the reason on the field', async ({ page }) => {
    await page.goto('/admin/cities');

    await clickUntil(page.getByRole('button', { name: /new city/i }), page.getByLabel('City name'));

    await page.getByLabel('City name').fill('Duplicate E2E');
    await page.getByLabel('State').selectOption({ label: 'Uttar Pradesh' });
    // `lucknow` is seeded. The unique index added in 0038 is what refuses this; the
    // point of the assertion is that the administrator sees a sentence about slugs
    // rather than a raw `23505`.
    await page.getByLabel('Address').fill('lucknow');
    await page.getByRole('button', { name: /add city/i }).click();

    await expect(formAlert(page)).toContainText(/slug/i, { timeout: 15_000 });
    // Nothing was created.
    await expect(page.getByRole('listitem').filter({ hasText: 'Duplicate E2E' })).toHaveCount(0);
  });

  test('a slug that collides with a route is refused before it reaches the database', async ({
    page,
  }) => {
    await page.goto('/admin/cities');

    await clickUntil(page.getByRole('button', { name: /new city/i }), page.getByLabel('City name'));

    await page.getByLabel('City name').fill('Reserved E2E');
    await page.getByLabel('State').selectOption({ label: 'Uttar Pradesh' });
    await page.getByLabel('Address').fill('scholars');
    await page.getByRole('button', { name: /add city/i }).click();

    await expect(formAlert(page)).toContainText(/reserved/i, { timeout: 15_000 });
  });

  test('a city with no coordinates says so, because nothing else would', async ({ page }) => {
    const slug = `${SLUG.slice(0, 50)}-nc`;
    await page.goto('/admin/cities');

    await clickUntil(page.getByRole('button', { name: /new city/i }), page.getByLabel('City name'));

    await page.getByLabel('City name').fill('Nocoords E2E');
    await page.getByLabel('State').selectOption({ label: 'Uttar Pradesh' });
    await page.getByLabel('Address').fill(slug);
    await page.getByRole('button', { name: /add city/i }).click();

    const row = page.getByRole('listitem').filter({ hasText: 'Nocoords E2E' });
    await expect(row).toBeVisible({ timeout: 15_000 });
    // `prayer_cities()` silently omits a city with no position (migration 0019), so
    // the absence has to be visible here or it is invisible everywhere.
    await expect(row.getByText(/no coordinates/i)).toBeVisible();
  });

  test('one coordinate without the other is refused', async ({ page }) => {
    await page.goto('/admin/cities');

    await clickUntil(page.getByRole('button', { name: /new city/i }), page.getByLabel('City name'));

    await page.getByLabel('City name').fill('Halfpos E2E');
    await page.getByLabel('State').selectOption({ label: 'Uttar Pradesh' });
    await page.getByLabel('Address').fill(`${SLUG.slice(0, 50)}-hp`);
    await page.getByLabel('Latitude').fill('28.367');
    await page.getByRole('button', { name: /add city/i }).click();

    // A city at (28.367, 0) is in the Atlantic, and the prayer widget would present
    // its times as local. Refused by the schema and again by `admin_upsert_city()`.
    await expect(formAlert(page)).toContainText(/position/i, { timeout: 15_000 });
    await expect(page.getByRole('listitem').filter({ hasText: 'Halfpos E2E' })).toHaveCount(0);
  });
});

test.describe('and it is behind the staff gate', () => {
  test.use({ storageState: storageStateFor('scholar') });

  test('a teacher cannot open the city administration', async ({ page }) => {
    await page.goto('/admin/cities');
    // The proxy rewrites to /403 before routing; `requireStaff` and RLS are the two
    // layers behind it. This asserts the outermost one is wired to the new route,
    // which it is by virtue of the route group rather than per-page configuration.
    await expect(
      page.getByRole('heading', { level: 1, name: /don.t have access/i }),
      '/admin/cities did not refuse a non-staff account with the 403 page',
    ).toBeVisible();
  });
});
