/**
 * Whether the site's *navigational furniture* prefetches.
 *
 * It does not, and this is a correctness fix before it is a performance one.
 *
 * ## What was measured
 *
 * Under Next 16's segment cache, one `<Link>` in the viewport does not make one
 * request — it makes one per segment. A single link to `/about` was measured
 * issuing **five** `_rsc` requests totalling ~75 KB. The header carries four nav
 * links plus the wordmark and the footer carries sixteen more, all in or near the
 * viewport on every page in the product, so every page view fired a background
 * full render of every other page reachable from the chrome.
 *
 * On `/scholars` at 1440×900 that was **52 `_rsc` requests and roughly 300 KB** of
 * speculative payload per page view — an amplification of both the visitor's data
 * and the server's render load for navigations nobody made.
 *
 * ## Why it was not merely wasteful
 *
 * Beyond a few dozen concurrent prefetches, Next 16.2.12's client prefetch
 * scheduler **wedges permanently**. Measured with a 40-iteration probe against a
 * production build: on 7 of 40 loads of `/scholars`, checking a filter left the
 * URL unchanged for ever — and after that point a second `router.push` and an
 * ordinary `<Link>` click were *also* dead. `document.visibilityState` was
 * `visible`, `requestAnimationFrame` fired, the pending-reveal queue (`$RB`) was
 * empty, the console was clean, and the navigation's own RSC response had already
 * arrived complete (42.9 KB in 15 ms). The data was there; the router never
 * committed it, and never would.
 *
 * The scheduler's bandwidth gate is a plain counter (`inProgressRequests`,
 * `node_modules/next/dist/client/components/segment-cache/scheduler.js`) that is
 * decremented only when a prefetch subtask's `closed` promise resolves. Four
 * subtasks that never close is all it takes for the default-priority queue to stop
 * for the lifetime of the document. The more prefetches a page fires, the likelier
 * that is — which is why it presented as an intermittent E2E flake in
 * `01-discover-and-enquire` and `03-enquiry-lifecycle` rather than as a bug report.
 *
 * ## What still prefetches
 *
 * The links a visitor is actually about to click: the scholar cards in a result
 * grid, the primary calls to action, and the in-page destinations a page offers as
 * its next step. Prefetch is kept where the hit rate is high and the destination is
 * cached and shared; it is dropped on chrome that is present on every screen and
 * clicked on almost none of them. The dashboard sidebar reached the same
 * conclusion independently in M9 — see `dashboard-sidebar.tsx`.
 */
export const NAV_PREFETCH = false;
