import { expect, test } from '@playwright/test';

/**
 * Asserts that every `<Suspense>` boundary on the public routes actually resolves
 * and puts its content on screen.
 *
 * React 19.2 streams a boundary's content into a hidden
 * `<div id="S:n" hidden>` staging container, queues the boundary on a global
 * `$RB`, and reveals it on an animation frame. So there is a window in which the
 * real content is fully present in the DOM and entirely unreachable — which
 * defeats every cheap assertion: `textContent` reads straight through
 * `display:none`, and `curl | grep` finds the markup because the markup genuinely
 * is in the response. `/scholars` was called "rendering results" on that basis
 * while showing a skeleton.
 *
 * The assertions are therefore made against things unreachable DOM cannot satisfy:
 *
 *   1. React's own bookkeeping — an empty reveal queue and no boundary left in
 *      the pending (`$?`) or postponed (`$~`) state.
 *   2. No staging container left holding content.
 *   3. `offsetParent`, via `toBeVisible`, for content that only exists inside a
 *      boundary. Never text.
 *
 * Note that this must run in a **painted** viewport, which Playwright gives us:
 * `requestAnimationFrame` does not fire in a tab the browser is not painting, so
 * in a background tab these invariants fail for a legitimate reason and prove
 * nothing. That distinction cost an entire investigation — see ADR-003.
 */

/** Routes that render something real inside a `<Suspense>` boundary. */
const ROUTES = [
  { path: '/', name: 'home' },
  { path: '/scholars', name: 'browse' },
  { path: '/scholars?verified=1&sort=rating', name: 'browse (filtered)' },
  { path: '/login', name: 'login' },
];

for (const route of ROUTES) {
  test(`no boundary is left unrevealed on ${route.name}`, async ({ page }) => {
    await page.goto(route.path);

    // The flush is driven by setTimeout, so give it a chance to run before
    // sampling. Swallow the timeout: the assertions below must be what fails, so
    // that a failure reports *which* invariant broke rather than "timed out".
    await page
      .waitForFunction(
        () => {
          const queue = (window as unknown as { $RB?: unknown[] }).$RB;
          return !Array.isArray(queue) || queue.length === 0;
        },
        undefined,
        { timeout: 15_000 },
      )
      .catch(() => {});

    const state = await page.evaluate(() => {
      const queue = (window as unknown as { $RB?: unknown[] }).$RB;

      const markers: string[] = [];
      const walker = document.createTreeWalker(document, NodeFilter.SHOW_COMMENT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const data = (node as Comment).data;
        if (data.startsWith('$')) markers.push(data);
      }

      return {
        queued: Array.isArray(queue) ? queue.length : 0,
        unrevealed: markers.filter((m) => m === '$?' || m === '$~'),
        stagedWithContent: [...document.querySelectorAll('div[id^="S:"][hidden]')]
          .filter((d) => (d.textContent ?? '').trim().length > 0)
          .map((d) => d.id),
      };
    });

    expect(state.queued, 'boundaries queued for reveal but never flushed').toBe(0);
    expect(state.unrevealed, 'boundaries still pending or postponed').toEqual([]);
    expect(state.stagedWithContent, 'content stranded in a hidden staging container').toEqual([]);
  });
}

test('browse renders results and filters that a visitor can actually see', async ({ page }) => {
  await page.goto('/scholars');

  // The result count and the sidebar both live inside the boundary. `toBeVisible`
  // is an `offsetParent`-style check, which is the point — the previous failure
  // mode put all of this in the DOM and none of it on screen.
  await expect(page.getByRole('heading', { level: 2, name: /\d+ scholars?/ })).toBeVisible();

  const cards = page.locator('ul.flex-col > li').filter({ has: page.locator('h3') });
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeGreaterThan(0);

  // Interactive filtering is the part that needs hydration, and hydration only
  // completes once the boundary is revealed — so this asserts the fix twice.
  await page.setViewportSize({ width: 1440, height: 900 });
  // Scoped to `main`: while a streamed boundary is being revealed, React can hold
  // a second copy of it in the hidden `<div id="S:n" hidden>` staging container
  // outside `main`, and an unscoped locator then resolves to both. Stranded
  // content is asserted separately above; this step is about the visible panel.
  await page.locator('main aside input[name="verified"]').check();

  await expect(page).toHaveURL(/verified=1/);
  await expect(page.getByRole('heading', { level: 2, name: /\d+ scholars?/ })).toBeVisible();
});
