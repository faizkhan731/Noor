import { expect, test, type Browser, type Page } from '@playwright/test';

import {
  REVIEW_FIXTURE_IDS,
  backdateSavedSearch,
  deleteSavedSearch,
  runSavedSearchCron,
} from './support/db';
import { LISTED_SCHOLAR, storageStateFor } from './support/roles';

/**
 * Saved searches and "notify me on new matches" (docs/03 UF-1, docs/10 §2,
 * migration 0048).
 *
 * The table existed from migration 0005 and nothing wrote to it — the docs
 * promised a saved search and an alert, and there was neither. This is the
 * journey a seeker takes: save a search, find it in their dashboard, be told
 * when a new scholar matches, and turn that off or remove it.
 *
 * "Hafiz in Lucknow" because the seed guarantees exactly that scholar
 * (`LISTED_SCHOLAR`). Serial, because each step builds on the saved row the
 * previous one made; the row and every alert it produced are deleted afterwards.
 */

test.describe.configure({ mode: 'serial' });

const SEEKER_ID = REVIEW_FIXTURE_IDS.seeker;
/** What `canonicalQuery()` stores for the search below — the matched city by slug. */
const CANONICAL = { title: ['hafiz'], city: 'lucknow' };
const SEARCH = '/scholars?title=hafiz&city=Lucknow';
const LABEL = 'Hafiz in Lucknow';

async function seekerPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ storageState: storageStateFor('seeker') });
  return context.newPage();
}

test.beforeAll(async () => {
  // A previous interrupted run would otherwise make "Save search" read "saved".
  await deleteSavedSearch(SEEKER_ID, CANONICAL, LABEL);
});

test.afterAll(async () => {
  await deleteSavedSearch(SEEKER_ID, CANONICAL, LABEL);
});

test('a seeker saves a search, and the same search spelt differently is recognised', async ({
  browser,
}) => {
  const page = await seekerPage(browser);
  await page.goto(SEARCH);

  const save = page.getByRole('button', { name: 'Save search' });
  await expect(save).toBeVisible();
  await save.click();

  await expect(page.getByText('Search saved.').filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /search saved/i })).toBeVisible();

  // Read back from the server, not left over from local state.
  await page.reload();
  await expect(page.getByRole('link', { name: /search saved/i })).toBeVisible();

  // Same people, different URL: order, case and a sort change nothing.
  await page.goto('/scholars?city=lucknow&sort=rating&title=hafiz');
  await expect(page.getByRole('link', { name: /search saved/i })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save search' })).toHaveCount(0);

  await page.context().close();
});

test('the dashboard lists it, and it opens the live search', async ({ browser }) => {
  const page = await seekerPage(browser);
  await page.goto('/dashboard');

  // Reachable from the sidebar, not only by URL.
  await page.getByRole('link', { name: 'Saved searches' }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/dashboard\/saved-searches$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Saved searches' })).toBeVisible();

  const card = page.locator('li').filter({ hasText: LABEL, visible: true }).first();
  await expect(card).toBeVisible();
  await expect(card.getByText(/no new matches yet/i)).toBeVisible();
  await expect(card.getByRole('switch', { name: `Alerts for ${LABEL}` })).toBeChecked();

  await card.getByRole('link', { name: /see results/i }).click();
  // Parameters, not the raw string: jsonb keeps keys in its own order.
  await expect(page).toHaveURL(/\/scholars\?/);
  const params = new URL(page.url()).searchParams;
  expect(params.getAll('title')).toEqual(['hafiz']);
  expect(params.get('city')).toBe('lucknow');
  await expect(
    page.getByRole('link', { name: new RegExp(LISTED_SCHOLAR.name) }).first(),
  ).toBeVisible();

  await page.context().close();
});

test('a scholar who joins after the search was saved is announced — once', async ({ browser }) => {
  const base = test.info().project.use.baseURL!;

  // Saved just now, every matching scholar predates the search: nothing is new.
  const quiet = await runSavedSearchCron(base);
  expect(quiet.notified, 'a scholar published before the search was saved is not news').toBe(0);

  // Move the search back in time; the seeded Hafiz in Lucknow is now "new since".
  const id = await backdateSavedSearch(SEEKER_ID, CANONICAL, '2000-01-01T00:00:00Z');
  const first = await runSavedSearchCron(base);
  expect(first.notified).toBeGreaterThanOrEqual(1);

  const page = await seekerPage(browser);
  await page.goto('/dashboard/notifications');
  const alert = page.locator('li, article').filter({ hasText: LABEL, visible: true });
  await expect(alert).toHaveCount(1);
  await expect(alert).toContainText(/new scholars? match/i);
  await expect(alert).toContainText(LISTED_SCHOLAR.name.replace(/^Hafiz /, ''));

  // The watermark moved: a second run announces nothing again.
  await runSavedSearchCron(base);
  await page.reload();
  await expect(page.locator('li, article').filter({ hasText: LABEL, visible: true })).toHaveCount(
    1,
  );

  // And the dashboard says when the last alert went.
  await page.goto('/dashboard/saved-searches');
  await expect(
    page
      .locator('li')
      .filter({ hasText: LABEL, visible: true })
      .first()
      .getByText(/last alert/i),
  ).toBeVisible();
  expect(id).toMatch(/^[0-9a-f-]{36}$/);

  await page.context().close();
});

test('alerts can be turned off, and the search removed', async ({ browser }) => {
  const page = await seekerPage(browser);
  await page.goto('/dashboard/saved-searches');

  const card = () => page.locator('li').filter({ hasText: LABEL, visible: true }).first();
  const toggle = card().getByRole('switch', { name: `Alerts for ${LABEL}` });
  await toggle.click();
  await expect(
    page.getByText('Alerts off for this search.').filter({ visible: true }),
  ).toBeVisible();

  await page.reload();
  await expect(card().getByRole('switch', { name: `Alerts for ${LABEL}` })).not.toBeChecked();

  await card()
    .getByRole('button', { name: new RegExp(`Remove ${LABEL}`) })
    .click();
  await expect(page.getByText('No saved searches yet').filter({ visible: true })).toBeVisible();

  // Gone from the search page too.
  await page.goto(SEARCH);
  await expect(page.getByRole('button', { name: 'Save search' })).toBeVisible();

  await page.context().close();
});

test('an empty result offers "notify me", and a signed-out visitor is asked to sign in', async ({
  page,
}) => {
  // A city the seed has no scholars in, for a title that exists.
  await page.goto('/scholars?title=mufti&city=Lucknow');
  await expect(page.getByRole('heading', { name: /no matching scholars/i })).toBeVisible();

  const notify = page.getByRole('button', { name: 'Notify me when one joins' });
  await expect(notify).toBeVisible();
  await notify.click();

  await expect(
    page.getByText('Sign in to save this search').filter({ visible: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Sign in' }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  expect(decodeURIComponent(new URL(page.url()).searchParams.get('next')!)).toBe(
    '/scholars?title=mufti&city=Lucknow',
  );
});
