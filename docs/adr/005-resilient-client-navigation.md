# ADR-005 — Programmatic client navigation gets a deadline

**Status:** accepted (M10) · **Amends:** `docs/05-architecture.md` §1 (state lives in the URL),
`docs/07-component-inventory.md` (every client control that navigates)

## Context

On Next 16.2.12 / React 19.2.4 with `cacheComponents: true`, a navigation started **programmatically**
— `router.push`, `router.replace`, `router.refresh` from `useRouter()` — intermittently never
commits. The same navigation started by clicking a `<Link>` never fails.

Measured against a production build (`pnpm build && pnpm start`, port 3100), driving the real
controls in a real browser rather than a reproduction:

| navigation                                         | stalled |
| -------------------------------------------------- | ------- |
| `router.push` from the `/scholars` filter checkbox | 18/100  |
| `router.push` from the sort `<select>`             | 7/60    |
| `<Link>` click, header, different route            | 0/40    |
| `<Link>` click, result card                        | 0/40    |
| `<Link>` click, **same route**, new search params  | 0/60    |

When it stalls it stalls for ever, and it is completely silent. At the moment of failure:
`document.visibilityState === 'visible'`, `requestAnimationFrame` fires, the pending-reveal queue
`$RB` is empty, the console has no errors and no page errors, and the navigation's own
`PerformanceResourceTiming` reads `encodedBodySize=42979, responseEnd=426ms`. **The RSC payload has
already arrived, complete and byte-identical to the successful case.** A success sample and a stall
sample have identical request → response → finished event sequences. The router simply never applies
the payload, so `history.pushState` never runs and the page goes on rendering the previous state.

### Three shipped defects were this one bug

All three had been written off as flakes, and one of them is the most important transition in the
product:

1. **The discovery filter that does nothing.** Ticking "Sanad Verified only" left the URL and the
   results unchanged (`01-discover-and-enquire`, `reveal`).
2. **PRD TS-1: Accept.** `BookingActions` ran
   `startTransition(async () => { await acceptBooking(); router.refresh() })`. From the failing
   trace: `POST /dashboard/requests/<id>` for `acceptBooking` returned **200** with
   `x-action-revalidated: 1`, and the follow-up RSC GET 71 ms later returned **55,871 bytes
   containing "Shared because this enquiry was accepted" and the seeker's phone number**. The router
   never committed it. Because `isPending` came from a `useTransition` that covered the navigation as
   well as the mutation, Accept and Decline stayed `[disabled]` for ever, with no error alert —
   because there was no error. A scholar clicking Accept had a roughly one-in-eight chance of being
   told nothing had happened, on an enquiry the database had accepted and the seeker had been
   notified about.
3. **The `/admin/audit` link that would not navigate** in M9, worked around with plain anchors
   without the class being recognised.

## Ruled out by measurement

Recorded so nobody re-runs them:

- **Prefetch volume.** The hypothesis was connection-pool starvation: `/scholars` was issuing 44–52
  speculative `_rsc` requests per page view over HTTP/1.1. It was taken to **0** and the stall rate
  did not move (8/60 → still ~13%). Worth doing on its own merits — see below — but not the cause.
- **A component-owned `useTransition` wrapper.** Removing it from `AutoSubmit` gave 18/100. No better.
- **The unpainted-tab `requestAnimationFrame` trap** of the withdrawn ADR-003. rAF fires and the tab
  reports `visible` at the moment of failure, which is precisely the check ADR-003 failed to make.
- A truncated, aborted or slow response; a server-side hang; `'use cache'` staleness (`rm -rf .next`
  throughout); rate limiting (`booking.accept` has no bucket).

## The one isolated difference between the working and the failing path

Both paths end in the same call. `next/dist/client/components/app-router-instance.js`:

```js
// router.push / router.replace — the fourth argument is the link instance
dispatchNavigateAction(href, 'push', scrollBehavior, null, options?.transitionTypes);
```

`<Link>`'s click handler passes its own `LinkInstance` where `router.push` passes `null`. The only
thing that argument does is reach `setLinkForCurrentNavigation`
(`next/dist/client/components/links.js`):

```js
function setLinkForCurrentNavigation(link) {
  startTransition(() => {
    linkForMostRecentNavigation?.setOptimisticLinkStatus(IDLE_LINK_STATUS);
    link?.setOptimisticLinkStatus(PENDING_LINK_STATUS);
    linkForMostRecentNavigation = link;
  });
}
```

`setOptimisticLinkStatus` is the setter from a `useOptimistic` hook inside the `<Link>` component.
So a link-initiated navigation performs a `useOptimistic` write inside a transition on the way to
dispatching the navigate action, and a programmatic one performs no write at all — `link?.` is
`null`, and the transition body is a no-op.

That is a difference in what React is asked to schedule, on the exact axis (transitions, optimistic
state, the action queue) where a navigation that is dispatched but never committed would live. It is
**not a proof of causation**, and this ADR does not claim one: we have an isolated difference and a
0/140-versus-25/160 split that lines up with it, not a mechanism traced to completion in React's
scheduler. It is recorded because it is the first thing to check when this is next investigated.

## Decision

Route every programmatic navigation in the product through
`src/shared/navigation/resilient-router.ts`, which gives each one a **deadline** and completes it as
a document navigation if it has not landed.

```
useResilientRouter()          → { push, replace }   deadline 3 s
useResilientRefresh(settled)  → { pending, refresh } deadline 6 s
```

Four properties make this a safe thing to do rather than a blunt reload:

- **The fallback is the unenhanced path the control already supports.** The filter panel is a real
  `<form method="get">`, sort is a real link, and a booking page re-read from the server shows the
  same thing. Nothing is retried that might apply twice; the mutation has already committed by the
  time a refresh is armed.
- **The deadlines are far longer than a real navigation**, measured at 40–80 ms locally, so a slow
  connection is never mistaken for the defect. 3 s for a navigation; 6 s for a post-mutation refresh,
  which is a write plus a re-render.
- **It refuses to fire if the URL moved elsewhere meanwhile.** The reader got where they were going
  by another route, and yanking them back would be worse than the bug.
- **`useResilientRefresh` derives `pending` from a server-rendered `settled` value**, not from
  `useTransition`. Tying a control's disabled state to a router transition is exactly how the Accept
  button came to be disabled for ever: the mutation had succeeded and only the navigation was stuck.
  `settled` is a value guaranteed to change once the refresh lands — a booking's status, a review's
  reply, a row count.

Post-fix, the same probes: **0/100 filter, 0/100 sort, 0/60 accept.** The fallback demonstrably
fires rather than being decorative: 6 of 60 accepts recovered at 3388–3411 ms — the 3 s deadline plus
a document load — and the other 54 committed normally in under 1.5 s.

### Enforced, not just documented

`tests/unit/router-guard.test.ts` scans `src/` and fails on any reintroduced bare
`router.push` / `router.replace` / `router.refresh`, in the same spirit as the contrast gate and the
`'use server'` export gate: a one-in-eight production mystery becomes a millisecond of CI. The guard
file itself is the single exemption.

`router.refresh` has a second register, `BARE_REFRESH_ALLOWED`, listing the six components where a
bare refresh is deliberate **with the reason for each** — in every case the outcome the user needs is
local state or a separately guarded navigation, so a stalled refresh costs nothing. A new entry there
is a decision someone made on purpose, which is the point of listing them rather than
pattern-matching them away. A third test asserts every recorded exemption still exists and still
calls `router.refresh`, so the register cannot rot into a permanent hole.

## Consequences

**This mitigates a symptom. It does not remove the cause.** The bug is in the framework, it is still
there, and every programmatic navigation in this product still has a roughly one-in-eight chance of
needing a full document load to complete — which is slower, loses client state, and re-runs the
`<Suspense>` streaming for the whole page. What the guard buys is that the failure is now **visibly
slow instead of silently wrong**, which is the difference between an annoyance and a scholar being
told their acceptance did not happen.

**Revisit on the next Next.js upgrade.** Concretely: re-run the probe (drive the `/scholars` filter
checkbox 100 times against a production build and count how many leave the URL unchanged), and if it
is 0/100, delete `resilient-router.ts`, the guard test and its register in one change. Do not delete
them because the code looks redundant — it looks redundant now.

Next has an experimental `appNavFailHandling` flag (`nav-failure-handler.js`) which forces a hard
navigation to `window.next.__pendingUrl`. It does **not** cover this: it is triggered from an
`error` / `unhandledrejection` handler, and this failure throws nothing. Worth re-checking when it
stabilises.

**Twenty-two files import the hook** rather than `useRouter`. That is the cost, and it is why this
ADR exists — a workaround this widely spread is one somebody will otherwise "simplify" away, and the
reason it is there is not visible from any single call site.

**The prefetch budget was kept.** Not the cause, but measured and worth having on its own: `_rsc`
requests per page view went from 44–52 to **0** on `/scholars`, 11 to **0** on a scholar profile, and
22 to 12 on the home page. One `<Link>` to `/about` was issuing five `_rsc` requests totalling
~75 KB, and the six result cards were 24 requests and ~260 KB. Rationale in
`src/shared/layout/nav-prefetch.ts`.

## Amendment — `<Link>` is not immune (same-route filter links)

The table above measured `<Link>` at 0/140. That held for the routes measured. It does **not** hold
for a same-route, search-param-only `<Link>` into a larger render — the shape of every admin filter
tab. Against an isolated production build, 10 clicks per tab: `/admin/users` "Everyone" 9–10/10
stalled, "Teachers" 4/10, `/admin/scholars` "All" 8–9/10, "Listed" 5–7/10; tabs into a 0–1 row list
0/10. Disabling prefetch on the tabs changed nothing (0/10 → 10/10 on "Everyone" still). Instrumenting
Next's client router showed the stalled click fetching the payload, writing it into the navigation
task (`finishNavigationTask` exit 0, no swallowed error in `navigateToUnknownRoute`) and returning the
new state — React then never commits it. This is the same size threshold the `/admin/audit` "Clear"
anchor recorded in M9.

Remedy: **document navigation** for same-page filter links —
`src/shared/navigation/document-link.tsx`, used by `FilterTabs` and the console's same-page
"Clear"/"Older"/"Back to newest" links, generalising the M9 `/admin/audit` anchor. This ADR's own
deadline was tried first (a `<Link>` that arms `useResilientRouter`'s 3 s fallback): every click
landed, 90/90, but "Everyone" and "All" stalled on every client attempt, so the most-used tab cost
~3.2 s per click against ~0.3 s for a document load. Where the stall is near-certain the fallback is
the wrong default. Cross-route `<Link>`s are unchanged. Re-measure with the same probe on the next
upgrade; if same-route `<Link>`s commit, `DocumentLink` can go back to `<Link>`.

## Amendment 2 — the refresh deadline counts from the payload, not the click

`useResilientRefresh`'s flat 6 s deadline was the right fallback and the wrong clock. On the larger
console pages the post-mutation refresh stalls on nearly every attempt, so every Suspend, Restore and
"Publish my profile" waited out the whole deadline before the reload — although the write had committed
in ~150 ms and the refresh's RSC payload had **arrived complete** at ~250 ms. Measured against an
isolated production build (`next build && next start -p 3107`, painted Playwright page,
`visibilityState: visible`):

| action                                      | stalled       | before: median (range) | after: median (range) |
| ------------------------------------------- | ------------- | ---------------------- | --------------------- |
| `/admin/users` Suspend + Restore (×10 each) | 17/20 → 19/20 | 6.86 s (0.32–7.69 s)   | 1.33 s (0.99–2.13 s)  |
| scholar's Publish / Hide (×5 each)          | 7/10 → 10/10  | 6.85 s (0.19–6.88 s)   | 1.32 s (1.31–1.34 s)  |

Times are click → the **server-rendered** result visible (the row's `suspended` badge, the toggle's
heading), not a control flipping locally. The residual ~0.65 s after the reload fires is the document
load and Suspense reveal of the page itself.

**The change.** `useResilientRefresh` now watches resource timing (`PerformanceObserver`, `buffered`) for
the refresh's own payload — same origin, same pathname, an `_rsc` parameter, started after `refresh()`
was called — and reloads `COMMIT_GRACE_MS` (500 ms) after its `responseEnd` if `settled` still has not
changed. `REFRESH_DEADLINE_MS` (6 s from the click) stays as the backstop for a browser that reports no
resource timing. A server action's own POST has no `_rsc` and an earlier prefetch fails the start-time
test, so neither arms the grace.

**Why 500 ms is safe.** On every successful refresh measured (the publish toggle, 7 of 7), React
committed **1–2 ms** after the payload's `responseEnd`. A slow connection cannot be mistaken for the
stall, because the clock does not start until the bytes are in the browser — which is the property the
flat deadline lacked. 500 ms leaves two orders of magnitude for a slow phone rendering a large page; a
false positive costs one document load, which is the unenhanced path these pages support anyway.
`tests/unit/router-guard.test.ts` holds the grace between 200 ms and the backstop and asserts the
observer is there.

No call site changed: every one of the ~20 `useResilientRefresh` users — including
`features/onboarding/components/publish-toggle.tsx`, which this change fixes without touching — gets
the shorter recovery. The decision to reload rather than retry stands: on these pages a second
`router.refresh()` stalls as reliably as the first.

## Related

ADR-006 records a second measured divergence between Next 16.2's documented and actual behaviour,
found during the same investigation: `updateTag` on a build-time prerender serves one stale response.
ADR-003 is **withdrawn** — the "defect" it described was an unpainted browser tab, and the discipline
that came out of it (confirm anything that looks like a framework bug in a painted viewport, and
distrust a minimal reproduction that may only reproduce your instrument) is what made this
investigation trustworthy.
