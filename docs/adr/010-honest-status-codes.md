# ADR-010 — Honest status codes: `authInterrupts`, and refusals decided in the proxy

**Status:** accepted (2026-10-17) · **Amends:** `docs/09-auth-flow.md` §7 · **Builds on:** ADR-001,
ADR-002

## Context

Two classes of response told anything that reads status codes — a monitor, a crawler, a test, an API
client following a URL — the opposite of what a person saw.

- **403.** A seeker on `/admin/*` got the "You don't have access" page with **HTTP 200**. The proxy
  did `NextResponse.rewrite(new URL('/403'), { status: 403 })`, but Next's router never applies a
  rewrite's `status` (`server/lib/router-utils/resolve-routes.js` returns a `statusCode` for
  redirects and refreshes, not for `x-middleware-rewrite`). The unit test asserted the status on the
  `NextResponse` object, which is why nobody noticed. A seeker on a scholar-only page
  (`/dashboard/opportunities`) went through `requireRole()` → `redirect('/403')`, also ending on 200.
- **404.** Another user's `/dashboard/my-requests/<id>`, or an id that never existed, rendered "This
  page could not be found" with **HTTP 200**.

The root cause is the same for both, and is structural rather than a bug. Next's streaming guide
("The HTTP contract") is explicit: once a Suspense fallback renders, the status is committed.
Every signed-in route renders inside `DashboardShell`, whose header and sidebar are Suspense
boundaries over per-user data, and under Cache Components (ADR-001) a page's own session read must
sit inside a boundary or the build fails. So **no signed-in page can set a status from its own
render** — `notFound()` and `forbidden()` there can only produce the documented outcome, a 200 with
`<meta name="robots" content="noindex">`.

## Decision

### 1. Enable `experimental.authInterrupts` — adopted

The product owner approved it; it was evaluated first under Cache Components and the proxy, against a
production build (`next build && next start`):

- `/403/page.tsx` now just calls `forbidden()`. Because it reads nothing dynamic, it is **prerendered
  as a 403**: `.next/server/app/403.meta` records `"status": 403`, and the build still lists it `○`
  (static). `app/forbidden.tsx` renders the UI (the old `/403` markup).
- The proxy rewrites refusals to `/403`, and the response takes its status from the prerender:
  **a rewrite answers 403 with the attempted URL still in the address bar.**
- `/login` and `/kitchen-sink` remain `○` in the build output, so the root `forbidden.tsx` (which,
  like `not-found.tsx`, is part of every route's tree) did not make anything dynamic. It reads no
  session for exactly that reason, so it has no account slot.

What it does **not** do, measured: called from inside a streamed boundary, `forbidden()` renders
`forbidden.tsx` _inside_ the nearest layout. Called before streaming (the `/403` prerender), it renders
under the root layout only. So the file must carry its own header and `<main>` for the second case,
and then duplicates `DashboardShell`'s in the first — two headers, two `<main>` landmarks. A body-only
`forbidden.tsx` with a `/403/layout.tsx` was tried and fails the other way: the pre-stream path
skips nested layouts, so `/403` rendered with no chrome. Hence **`requireRole()` keeps
`redirect('/403')`** for the rare refusal the proxy misses; mid-stream that is a client hop to `/403`,
which answers 403.

### 2. Refuse in the proxy, before rendering

The proxy is the only layer that runs before the status is committed, and Next's docs name it as the
place for exactly this (`loading.md` § Status Codes: "run this check in proxy … to rewrite missing
slugs to a not-found route"). `lib/auth/route-access.ts` holds two pure tables, unit-tested:

- **`ROLE_GATES`** — `/admin` → moderator; `/dashboard/{opportunities,applications,profile}` and the
  sub-pages of `/onboarding/scholar` → scholar. Refused → rewrite to `/403`. It reads the JWT claim
  only; the page guard takes the _lower_ of claim and `user_roles`, so anything refused here is refused
  there too. `tests/unit/route-access.test.ts` reads every `page.tsx` in `src/app` and fails if a
  page's `requireRole`/`requireStaff` and the table disagree, in either direction.
- **`DETAIL_ROUTES`** — the five caller-scoped `[id]` pages plus `/dashboard/reviews/new?booking=`.
  The proxy runs **the same read under the same RLS** as the page (`select id … where id = $1` on
  `bookings` / `requests` / `conversations` / `verification_requests`, or `request_detail()` for an
  opportunity) using the client `updateSession` already built. Not visible → rewrite to `/_not-found`,
  Next's own not-found route, prerendered as a 404. A non-uuid id is a 404 with no query.
  - Never on a router prefetch (`next-router-prefetch` / `next-router-segment-prefetch`): a list of
    twenty enquiries would otherwise cost twenty lookups for a speculative fetch.
  - **Fails open.** A lookup error passes the request through and the page decides, as before. This
    is the convenience layer; failing closed would turn a database blip into a 404 on a record that
    exists.
  - Static siblings of `[id]` (`/dashboard/my-requests/new`) are never probed; the test checks the
    list against the filesystem.

Every proxy response — redirect, rewrite or pass-through — keeps the CSP (ADR-002) and the rotated
session cookies, and everything under `/dashboard`, `/admin` and `/onboarding` now carries
`X-Robots-Tag: noindex, nofollow`, so the in-stream cases that remain are never indexable either.

## Measured (production build of this tree, `next start -p 3109`, curl with session cookies)

| Request                                                    | Before      | After                      |
| ---------------------------------------------------------- | ----------- | -------------------------- |
| seeker `GET /admin`, `/admin/users`                        | 200         | **403**, URL kept          |
| seeker `GET /dashboard/opportunities`, `/applications`     | 200 (hop)   | **403**, URL kept          |
| seeker `GET /dashboard/my-requests/<admin's request>`      | 200         | **404**                    |
| seeker `GET /dashboard/requests/<nil uuid>`, `/not-a-uuid` | 200         | **404**                    |
| seeker `GET /dashboard/reviews/new` (no `booking`)         | 200         | **404**                    |
| admin `GET /admin/verification/<nil uuid>`                 | 200         | **404**                    |
| own records, staff on `/admin`, admin on scholar pages     | 200         | 200 (unchanged)            |
| signed out on any of the above                             | 307 → login | 307 → login (unchanged)    |
| page guard refuses after the proxy passed (stale claim)    | 200 → 200   | 200 → client hop → **403** |

All carried `Content-Security-Policy`; all under the three prefixes carried `X-Robots-Tag`; every
403/404 body carried `<meta name="robots" content="noindex">`; axe found zero violations on the 403
and 404 pages.

## What remains a 200, and why that is acceptable

- **A record that disappears between the proxy's check and the page's read** — the page's
  `notFound()` fires mid-stream: 200 + `noindex` + `X-Robots-Tag`. A race of milliseconds.
- **A client-side navigation** into a refused URL: the RSC fetch receives the 403/404, the router
  treats a non-OK flight response as a cue for a document navigation, and the browser then gets the
  real status. Measured: one header, one `<main>`, correct page.
- **Public routes** keep their inline not-found state (`shared/feedback/not-found-state.tsx`), whose
  `notFound()` problem is a separate, documented 500; a proxy lookup on every public profile request
  would cost more than the status is worth there.

## Costs

- One indexed, RLS-scoped lookup on a detail-page document request — and the page repeats it. Detail
  pages only, never prefetches.
- `forbidden()` is experimental. If it is removed, `/403` reverts to rendering its markup and every
  refusal answers 200 again; `tests/unit/proxy.test.ts` pins the rewrite target, not the status, so the
  production check above is the one to re-run after a Next upgrade.
- A rewritten 403 page issues its link prefetches twice on load (18 small static segment requests
  instead of 9, once, within the first 100 ms). Finite and harmless; recorded so nobody mistakes it
  for a loop.

## Alternative not taken

`forbidden()` in `requireRole()` with a body-only `forbidden.tsx` in each route group
(`(dashboard)`, `(admin)`, `(onboarding)`) would keep the URL on the in-stream path too. It needs
three new files in route groups owned elsewhere, for a path that only a stale JWT reaches; revisit
if that path turns out to be common.
