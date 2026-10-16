# ADR-003 — Suspense boundaries appeared not to hydrate in production

**Status: WITHDRAWN — there was no framework defect.** The symptom was an artefact
of how I was measuring. Recorded in full because the investigation was long,
because two real defects were found along the way, and because the mistake is one
that will be made again by anyone driving a browser from a tool.

## What actually happened

Under Cache Components, a `<Suspense>` boundary whose content streams in appeared
to leave that content stranded in the hidden `<div id="S:n" hidden>` staging
container React streams it into, with the fallback still on screen. Measured on
`/scholars`: `$RB.length` of 4, boundary markers `$ $~ $~ $`, two staging
containers still holding content, zero result cards with an `offsetParent`, and a
completely clean console.

All of it was real. None of it was a bug.

**React schedules its batched Suspense reveal on `requestAnimationFrame`, and rAF
does not fire in a tab the browser is not painting.** Every browser measurement in
this investigation ran through a Chrome automation tab whose
`document.visibilityState` was `hidden`. So the reveal was correctly queued and
correctly never flushed — because nothing was on screen to flush it to. A visitor
looking at the page has a painted tab, and the reveal happens normally.

Ground truth, same production build, same URL:

| measurement context   | `visibilityState` | rAF fires | `/scholars`         |
| --------------------- | ----------------- | --------- | ------------------- |
| Chrome automation tab | **hidden**        | **no**    | 0 cards, 2 stranded |
| Playwright, headless  | visible           | yes       | 8 cards, 0 stranded |
| Playwright, headed    | visible           | yes       | 8 cards, 0 stranded |

A 30-line reproduction (`app/page.js` with one `<Suspense>` around one async
server component that awaits `searchParams` and sleeps 300ms) behaves identically:
stranded in the hidden tab, correct in a painted viewport, **with
`cacheComponents` both on and off**. The flag was never implicated either.

A workaround was written and shipped for about an hour — an inline script that
polled `$RB` and called `$RV($RB)`. It was then removed, along with this ADR's
original conclusion, after `/scholars` was measured in a painted viewport **with
the workaround deleted** and rendered all 8 cards, sidebar included, with nothing
stranded and an empty queue.

## The mistake, precisely

I found the rAF/background-tab trap _during_ this investigation — my first
workaround used rAF, silently never ran, and I correctly diagnosed why. I then
wrote that lesson into `AGENTS.md` and did not apply it to my own instrument. The
tool I was measuring with was subject to the exact condition I had just
documented.

The general rule, now in `AGENTS.md`: **assert `document.visibilityState` before
trusting any timing-dependent browser measurement**, and confirm anything that
looks like a framework bug in a painted viewport before believing it.

Two supporting errors made it easier to believe:

- I treated "calling `$RV($RB)` by hand fixes it" as proof of a missing call.
  It only proved the queue was unflushed, which is equally consistent with a
  browser that is not painting.
- The bare-app reproduction was checked with the _same_ hidden-tab instrument, so
  it "confirmed" the defect. A reproduction measured with a broken instrument
  reproduces the instrument.

## What was real, and was kept

- **Two home-page sections were genuinely invisible** in production — a
  `<Suspense fallback={null}>` around fully-cached content. Boundaries removed.
- **`--muted-foreground` was sand-500: 3.40:1 on the page, 3.22:1 on a sunken
  surface**, and `tests/unit/contrast.test.ts` _asserted_ the 3:1 large-text
  threshold for it. The allowance was the defect — the token labels form hints at
  `text-xs`. Now sand-600 (5.34:1), held to 4.5:1 on every light surface. This is
  a CSS-derived measurement, independent of rAF, and confirmed by unit test.
- **The verified badge drew `--accent-text` (gold-700) on `--accent-subtle`
  (gold-100): 4.43:1.** The test checked gold-800 on gold-100 and passed, so it
  measured a pairing the component did not use. Added `--accent-on-subtle`.
- **The filter sidebar, sort control and mobile filter sheet are restored.** They
  had been removed on the strength of the bad measurement; putting them back is
  correct regardless, and doing so is what surfaced the two contrast defects.
- **`tests/e2e/reveal.spec.ts` is kept.** It asserts a genuine invariant — no
  boundary left queued, no content stranded, results and filters visible and
  interactive — in a painted Playwright viewport. It would not have caught this,
  because there was nothing to catch, but it is the correct place to catch a real
  one.

## The record below

## The record below

Everything from here down is the investigation as it happened, kept because the
dead ends are the useful part. Six theories were refuted, two of my own
methodological mistakes are recorded, and option 1 — the retreat that removed the
sidebar — has since been reverted. Read it for the method, not the conclusions.

## What happens

In a `next build` + `next start` production server, a Suspense boundary that depends on
`searchParams` renders its content but **never hydrates**. Measured on `/login`:

| node                         | found | hydrated (`__reactFiber$`) |
| ---------------------------- | ----- | -------------------------- |
| `header a`                   | yes   | **yes**                    |
| `main#main`                  | yes   | **yes**                    |
| `form` (inside the boundary) | yes   | **no**                     |
| email input                  | yes   | **no**                     |
| submit button                | yes   | **no**                     |
| Turnstile container          | yes   | **no**                     |

`main` carries a `$~` marker — React's _postponed_ boundary — that is never completed on the client.
The Cloudflare script is never injected, because the effect that injects it never runs.

**The same page in `next dev` hydrates completely**: form and button get fibers, the challenge script
loads, the widget resolves and enables the button.

## Consequence

**Sign-in does not work in the production build.** The form is visible, the fields accept text, and
nothing happens on submit — the `onSubmit` handler was never attached. Nothing is logged, in the
browser or on the server.

This is the same failure family as the two missing home-page sections found in M7. That was diagnosed
as `fallback={null}` making a stuck boundary invisible, and fixed by deleting boundaries that were not
needed. That fix was correct as far as it went and it treated the symptom: the boundaries were never
resolving, and removing them only hid it where the content happened to be cacheable.

`/login` cannot be fixed the same way. `LoginContent` awaits `searchParams` to read `next` and
`error`, which is genuinely dynamic, so the boundary is legitimate.

## Reproduced in a bare Next app

A scratch project — `next@16.2.12`, `react@19.2.4`, no Tailwind, no Supabase, no proxy, no CSP, one
layout, one page — reproduces it exactly. The page renders two identical client components, one
inside a `<Suspense>` boundary whose async child awaits `searchParams`, one outside as a control.
Each reports hydration three ways: an effect that flips its text, a counter button, and the presence
of a `__reactFiber$` key.

| build                                                        | outside boundary       | inside boundary               |
| ------------------------------------------------------------ | ---------------------- | ----------------------------- |
| 16.2.12, `cacheComponents: true`                             | HYDRATED, button works | **not hydrated, button dead** |
| 16.2.12, `cacheComponents` absent                            | HYDRATED               | HYDRATED, button works        |
| `16.3.0-canary.97`, `cacheComponents: true`                  | HYDRATED               | **not hydrated, button dead** |
| 16.2.12, `cacheComponents: true`, client `useSearchParams()` | —                      | HYDRATED, button works        |

Three conclusions:

1. **It is not this application.** Nothing of Noor's is present in the reproduction.
2. **`cacheComponents` is the sole variable.** Removing the flag fixes it; nothing else changes.
3. **It is not fixed upstream.** `16.3.0-canary.97` fails identically, so there is no version to
   upgrade to. This is worth reporting to Vercel with the reproduction above.

## The sweep: it is not about `searchParams`

Extending the reproduction to other awaits, all with `cacheComponents: true`, production build:

| what the async server component awaits, inside `<Suspense>`   | hydrates? |
| ------------------------------------------------------------- | --------- |
| `searchParams`                                                | **no**    |
| `params`                                                      | **no**    |
| `cookies()`                                                   | **no**    |
| `new Promise(r => setTimeout(r, 30))` — no dynamic API at all | **no**    |

So the trigger is not a dynamic API. **Any async server component inside a Suspense boundary leaves
its client descendants unhydrated.** That is close to the whole point of streaming, and it means the
scope is every boundary in the application that contains a client component.

Measured on the real app, production build:

| route              | control                                   | hydrated |
| ------------------ | ----------------------------------------- | -------- |
| any                | site header                               | ✅       |
| `/scholars`        | hero search select (outside the boundary) | ✅       |
| `/scholars`        | 5 filter selects (inside)                 | ❌       |
| `/scholars`        | **34 filter checkboxes** (inside)         | ❌       |
| `/scholars/[slug]` | enquiry textarea                          | ❌       |
| `/scholars/[slug]` | enquiry submit button                     | ❌       |
| `/login`           | form + button (after the workaround)      | ✅       |

The browse page's entire filter panel does nothing. The enquiry form — UF-1, the money flow — cannot
be submitted. Both look completely normal.

## The workaround, verified

Do not await `searchParams` in a server component inside a boundary. Read the query string from the
client instead:

```jsx
'use client';
import { useSearchParams } from 'next/navigation';

export function ClientParams() {
  const params = useSearchParams();   // boundary still required, but it hydrates
  …
}
```

Measured in the same reproduction: hydrated, effect ran, button incremented, and the parameter was
read correctly. Applying this to `/login` means moving the `next` and `error` reads into
`LoginForm`, which is already a client component. `optionalNext()` is pure and has unit tests, so
the sanitising moves with it unchanged — and the server action re-sanitises regardless, which is
where that guarantee actually lives.

## What is known

- Not CSP. The M7 investigation observed the identical `$~`-never-resolved pattern when the
  application shipped no `Content-Security-Policy` at all.
- Not `fallback={null}`. This boundary has a real skeleton fallback.
- Not the app's own JavaScript throwing: the console is empty, and `header`/`main` hydrate.
- Production-build only, so the suspects are Turbopack's production output, PPR resume, or the RSC
  stream. M7 found a concrete instance of the last one — a flight payload that referenced row `f`
  and never emitted it.

## Next steps, in order

1. ~~Reproduce on a minimal app~~ — **done**, see above. Framework defect, not ours.
2. ~~Check whether canary fixes it~~ — **done**, it does not.
3. ~~Apply the workaround to `/login`~~ — **done.** `LoginForm` reads `next` and `error` with
   `useSearchParams()`; the page no longer awaits anything. Verified in a production build: form and
   button hydrate, the Turnstile script loads and resolves, the callback error renders, and the
   Playwright setup signs in all three roles through the real OTP flow. A side effect worth noting —
   `/login` moved from `◐ Partial Prerender` to `○ Static`, because nothing on it is dynamic now.

   **Still to sweep:** every other server component that awaits `searchParams` inside a boundary.
   `/scholars` matters most — an unhydrated filter panel is a browse page whose controls do nothing.
   Also unestablished: whether awaiting `params` or cookies inside a boundary fails the same way.
   Several routes do, and that should be measured rather than assumed.

4. **Add a hydration assertion to the E2E suite** so this class of bug cannot return silently. It is
   invisible to type checking, to lint, to unit tests, and to any browser check that asserts on text
   rather than on behaviour. The cheapest form is a shared helper that fails when a control inside a
   boundary has no React fiber.
5. Report upstream with the reproduction, and re-test on each Next release. When it is fixed the
   workaround can be reverted — it is a detour, not an improvement.

## Option B was tried, and reverted

`cacheComponents` was switched off and the caching migrated to `unstable_cache`. It fixed the
reproduction and **did not fix the application** — the enquiry form was still inert with the flag off,
so the flag was a sufficient cause in the repro but not the only one here. Reverted.

Two things learned from the attempt, both worth keeping:

- The revert was harder than the migration, because Prettier reflowed the code between the forward
  and reverse passes and a scripted reverse-transform matched partially. It left two query files
  syntactically broken mid-function and, more quietly, left `getFeaturedScholars` tagged
  `cacheTag('cities')` instead of `cacheTag('scholars', 'featured')` — a wrong cache tag that
  typechecks, passes every test, and would have served stale featured scholars indefinitely.
  **Do not bulk-script edits across this codebase.** One site at a time, verified.
- One correction to the sweep above: `/scholars`'s 34 filter checkboxes are a **server-rendered plain
  GET form**, deliberately built to work without JavaScript. They were never meant to hydrate and
  counting them as broken was wrong. The open question there is `AutoSubmit`, the client component
  that enhances that form.

## Progress on option A

The rule for each boundary: **nothing inside a `<Suspense>` may be an async server component.** Lift
the await above the boundary, or move the need for it to the client.

| boundary                                                                   | status                                                                |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `/login` — awaited `searchParams`                                          | ✅ `LoginForm` reads them with `useSearchParams()`; verified hydrated |
| `/scholars/[slug]` — `Enquiry` awaited `getCurrentUser()`                  | ✅ see below; verified hydrated and interactive                       |
| `/scholars` — `SearchResults` awaits `searchParams`                        | ☐ next. Measure `AutoSubmit` first                                    |
| `/` — 3 remaining boundaries (TrustStrip, FeaturedScholars, PopularCities) | ☐ contain `CountUp`, a client component                               |
| `/dashboard/*` (5), `/admin/*` (4), `/onboarding/*` (3)                    | ☐ all await `requireUser`/`requireStaff`                              |

**`Enquiry` is the useful precedent.** It awaited `getCurrentUser()` for two things: a button label
and a self-enquiry guard. Both were already enforced by `createBooking` — `auth: 'authenticated'` and
an explicit `scholar.id === ctx.userId` check — so the render-time auth was pure UX. Removing it made
`Enquiry` synchronous, which removed the boundary entirely, **and the page kept its static shell**
(`◐ Partial Prerender`). A signed-out visitor now pays one round trip: the action answers
`UNAUTHENTICATED`, and the client stashes the draft and redirects to sign-in exactly as before.

The general lesson: much of the awaited data inside these boundaries is only needed to _decorate_ a
control the server action already guards. Where that is true, the boundary can go and nothing is lost.
Where it is genuinely needed for correctness, the await lifts to the page and the route becomes
dynamic — a real cost, to be paid deliberately.

### `/scholars`: attempted, reverted, and worse than logged

First, a correction to the sweep table above. The desktop filter sidebar is not merely unhydrated —
it is **not on the page at all**. Measured in a production build:

```
aside.hidden.lg:block  →  inside DIV#S:1[hidden], display:none
                          44 inputs, never spliced out of React's streaming container
AutoSubmit             →  never ran (form has no data-enhanced)
SortSelect             →  not hydrated
results list           →  present, partly hydrated
```

So desktop browse ships with no filters and a dead sort control. That is more serious than "inert
controls" and should be the top of the queue.

**The attempted fix, and why it was reverted.** Following the `/login` precedent — move the
interactive part out of the async boundary and let it read `useSearchParams()` — the sidebar was
lifted into the page and `FilterPanel` made a client component. The page can legitimately
`await getCatalogue()` at the top, because that is a cached read rather than request data.

Result: the sidebar became _visible_, and **both** boundaries then sat permanently in their
fallbacks — so the results list disappeared as well. Strictly worse than the bug being fixed, so it
was reverted; `/scholars` is back to rendering results with a missing sidebar.

What that rules out: the failure is **not** simply "async server component inside `<Suspense>`". A
client component reading `useSearchParams()` inside a boundary hydrates in the bare reproduction and
did **not** resolve here. Something about this page — its two sibling boundaries, its async parent,
or the interaction between them — is not captured by the reproduction yet.

### The actual rule

The reproduction was extended until it matched `/scholars`, and it does — both fallbacks stay visible
forever, with the real content present in the DOM but never spliced in. Bisecting from there:

| repro page         | shape                                     | client child             | async-server child |
| ------------------ | ----------------------------------------- | ------------------------ | ------------------ |
| `/mitigation`      | 1 boundary, client child                  | ✅ hydrated              | —                  |
| `/client-in-async` | **async** page, 1 boundary, client child  | ✅ hydrated, interactive | —                  |
| `/`                | 1 boundary, async child                   | —                        | ❌                 |
| `/two-sync`        | sync page, 2 boundaries                   | ❌                       | ❌                 |
| `/two-async`       | async page, 2 boundaries                  | ❌                       | ❌                 |
| `/two-client`      | async page, 2 boundaries, **both** client | ✅ hydrated              | —                  |

**One `<Suspense>` boundary whose child is an async server component prevents hydration of _every_
boundary on the page.** Not just its own. The async-server boundary fails — already known — and it
takes its siblings down with it, however well-formed they are.

Two things follow, and both were unknowable before this:

1. **An async parent is irrelevant.** `/two-sync` fails identically, and `/client-in-async` — an async
   page — is fine. The earlier suspicion about async pages was wrong.
2. **Partial fixes make things worse, not better.** This is exactly why the `/scholars` attempt
   regressed: a correct new client boundary was added while the async `SearchResults` boundary stayed,
   so the new boundary was poisoned too and the results list disappeared along with the sidebar. The
   attempt was not wrong in kind — it was incomplete, and incomplete is worse than untouched here.

### Two more shapes ruled out

**The boundary cannot be removed.** `/scholars` awaits `searchParams`, and without a boundary the
build fails outright: _"Route /scholars: Uncached data was accessed outside of `<Suspense>`"_. Under
`cacheComponents` the boundary is mandatory for request data, and there is no route-level opt-out —
`export const dynamic` is rejected as incompatible with the flag.

**A client passthrough wrapper does not help.** Tested `/shell` in the reproduction:

```jsx
<Suspense fallback={…}>
  <HydrationShell>                        {/* 'use client', renders {children} */}
    <AsyncServer searchParams={…} />       {/* async server component */}
  </HydrationShell>
</Suspense>
```

Still unhydrated, fallback still visible. So the rule is stronger than "the direct child must be a
client component": **the boundary must contain no async server component anywhere in its subtree.**
There is no wrapper-shaped fix.

### A correction: option B was rejected on faulty evidence

Option B (turn `cacheComponents` off) was tried and reverted because "it did not fix the application".
That conclusion came from testing **one page — the scholar profile's enquiry form** — which had its
own, independent cause, since removing its async dependency later fixed it _with the flag still on_.

`/scholars` was never tested with the flag off. And the reproduction is unambiguous that with the flag
absent, a client component inside a boundary alongside an async server component hydrates fine. So B
would very likely have fixed `/scholars`, and B was dismissed for the wrong reason.

**The test to run before doing anything else:** re-apply the `unstable_cache` migration, then measure
`/scholars` hydration directly — `aside` visible, `data-enhanced` present on the filter form,
`SortSelect` carrying a fiber. If it passes, B is the answer for every remaining boundary and the
per-page restructuring below is unnecessary work.

Given what the wrapper test just ruled out, the realistic choice for `/scholars` under the flag is
client-fetched results, which costs server-rendered HTML on the main listing page. That is a worse
trade than losing PPR. **B now looks like the right call on the merits, not just the cheap one.**

### Option B was re-applied and tested. It does **not** fix `/scholars`.

The `unstable_cache` migration was redone (this time extracting tags from the existing `cacheTag()`
calls rather than retyping them, which is how a wrong tag was introduced the first time), the flag
switched off, and the build verified clean with no `Cache Components enabled` line. Measured on
`/scholars` in that production build:

```
sidebarVisible        false     ← aside still inside a hidden staging container
filterFormPresent     true      (34 checkboxes, in the DOM, not on the page)
autoSubmitRan         false
sortSelectHydrated    false
stuckStagingDivs      1
```

Identical to the flag being on. **So `cacheComponents` is not the cause of the `/scholars` failure at
all** — the correction in the section above, which argued B had been dismissed on faulty evidence, was
itself wrong. The faulty evidence was real; the conclusion drawn from it was not.

That is three predictions from the reproduction that did not hold on this page: the flag (twice) and
the client-wrapper shape. The reproduction reliably describes _a_ hydration failure under
`cacheComponents`; `/scholars` has a second, independent one that none of the seven repro pages
capture, and it survives with the flag removed.

### Bisection result: the trigger is not in `SearchResults`

Option B was reverted (cleanly this time — brace-matched extraction instead of regex, all 13 cache
tags verified by hand against intent, backups taken first). Then `/scholars` was bisected directly.

| step | change                                                                                                                            | sidebar visible | AutoSubmit ran |
| ---- | --------------------------------------------------------------------------------------------------------------------------------- | --------------- | -------------- |
| 0    | unchanged                                                                                                                         | ✗               | ✗              |
| 1    | JSON-LD `<script>` removed                                                                                                        | ✗               | ✗              |
| 2    | **`SearchResults` replaced by a trivial async child** — awaits `searchParams`, renders one `<form>` with `AutoSubmit` and a `<p>` | ✗               | ✗              |

Step 2 is the informative one. The replacement component has none of `SearchResults`' data fetching,
no catalogue, no city lookup, no search RPC, no cards, no pagination, no mobile sheet — and it fails
identically: rendered into the DOM, stranded in a hidden staging container, never spliced in.

**So nothing inside `SearchResults` is the cause.** The trigger is at the page, layout or route level.
That eliminates the entire component tree that three attempted fixes were aimed at, and it means the
remaining suspects are few: the `(discovery)` layout, the route's `generateMetadata`, the hero
`<section>` above the boundary, or something about this route's config.

### Upward bisection: not the layout either

A fresh route `/bisect/page.tsx` — root layout only, no `(discovery)` group, no `generateMetadata`,
no hero section, no JSON-LD — carrying the identical boundary shape (`<Suspense>` → async server
component awaiting `searchParams` → a client component):

```
probeRendered        true
probeVisible         false      ← stranded in a hidden staging container
autoSubmitRan        false
fallbackStillShowing true
```

Fails identically. So the trigger is **none of**: `SearchResults`' contents, the JSON-LD script, the
`(discovery)` layout, or the route's metadata. It is the boundary shape itself, exactly as the bare
reproduction says.

**That closes the `/scholars` question.** There is nothing page-specific to fix. Under
`cacheComponents`, this route cannot both read `searchParams` on the server and have working client
components inside the boundary — the boundary is mandatory for request data, no wrapper avoids it,
and no restructuring within the component tree helps. The only in-flag option is client-fetched
results, at the cost of server-rendered HTML on the primary listing page.

### The one genuinely open thread

With the flag **off**, the bare reproduction hydrates and this application does not. Everything else
now lines up; that single discrepancy does not, and it is what makes option B look useless when the
reproduction says it should work.

Since it is not the route, not the route group's layout, and not the page's contents, the remaining
difference between the two is what wraps _every_ route here: the **root layout** and the global
machinery around it — `proxy.ts` and its CSP, `next/font`, the theme provider, the site header and
its scroll observer. The reproduction has none of those.

**CSP is not it.** Tested first, because it was the one global that plausibly touches how inline
scripts run — and React completes a Suspense boundary _with_ an inline script. The reproduction was
rebuilt with `cacheComponents` off and Noor's production policy served from a `proxy.js`, verbatim
including `upgrade-insecure-requests` (which is present in production and would rewrite `http://`
subresource requests on a plain-http test server — the specific reason for suspicion):

```
repro · flag OFF · full production CSP
outside boundary   HYDRATED, button works
inside  boundary   HYDRATED, button works
```

Both hydrate. The hypothesis was wrong, and it is worth recording as wrong so nobody spends the same
hour on it.

**next-themes is not it either.** Added to the reproduction exactly as Noor mounts it —
`attribute="class"`, `defaultTheme="light"`, `enableSystem`, `disableTransitionOnChange`, with
`suppressHydrationWarning` on `<html>` — on top of the flag-off + CSP build:

```
repro · flag OFF · CSP · next-themes
outside boundary   HYDRATED, button works
inside  boundary   HYDRATED, button works
htmlClass          "light"        ← the provider's pre-hydration script really ran
```

Both hydrate. Two of the three globals I suspected are now eliminated, and both were eliminated
cheaply — roughly ten minutes each — which is the argument for continuing this way rather than
guessing at the application again.

**`next/font` is not it either.** All three families added exactly as Noor configures them — Fraunces,
Geist, Amiri, same subsets and weights, variables applied to `<html>` alongside the theme provider:

```
repro · flag OFF · CSP · next-themes · next/font
htmlClass   "fraunces_…__variable geist_…__variable amiri_…"   ← genuinely applied
outside     HYDRATED, button works
inside      HYDRATED, button works
```

### Three globals eliminated; switch tactics now

| candidate                                                   | verdict         |
| ----------------------------------------------------------- | --------------- |
| Content-Security-Policy (incl. `upgrade-insecure-requests`) | ✗ not the cause |
| `next-themes` + `suppressHydrationWarning`                  | ✗ not the cause |
| `next/font` (3 families, variables on `<html>`)             | ✗ not the cause |

The reproduction now carries the flag off, the production CSP, the theme provider and the fonts — and
hydrates perfectly. The application, with the flag off, does not.

**Stop adding candidates one at a time.** Building up has eliminated the cheap suspects and has not
found the cause; each further addition costs a build and tests one hypothesis. Invert it:

1. Copy Noor's real `src/app/layout.tsx` into the reproduction along with everything it imports —
   `SiteHeader`, `SiteFooter`, the `<Toaster>`, the skip link, `globals.css`.
2. Confirm the probe **fails** there. If it does, the cause is in the layout and bisecting down will
   find it in a handful of builds, and cannot miss an interaction between two globals the way adding
   them singly can.
3. If it still passes with the whole layout copied, the cause is not the layout at all — and the next
   suspects become the remaining differences: `proxy.ts` doing a Supabase session refresh on every
   request, `instrumentation.ts`, or `src/app/(discovery)/layout.tsx`.

**The proxy is not it either.** Tested with the strongest form of the hypothesis: an `async` proxy
making a real network round trip to Supabase before every render, _and_ writing cookies onto the
response — the two properties `updateSession()` adds over a header-only proxy.

```
repro · flag OFF · async proxy (network + cookie write) · CSP · themes · fonts
outside   HYDRATED, button works
inside    HYDRATED, button works
```

### Score: four hypotheses, four refutations

| candidate                                                 | verdict |
| --------------------------------------------------------- | ------- |
| Content-Security-Policy incl. `upgrade-insecure-requests` | ✗       |
| `next-themes` + `suppressHydrationWarning`                | ✗       |
| `next/font`, three families on `<html>`                   | ✗       |
| async proxy: network round trip + cookie writes           | ✗       |

The reproduction now carries the flag off, the production CSP, the theme provider, the fonts **and**
an async network-calling proxy — and still hydrates. The application, in the same flag state, does not.

Every one of those four was a plausible, reasoned guess. None was right. **The hypothesis-driven
approach has produced nothing here and should be abandoned**; each round costs a build and eliminates
one candidate out of an unbounded set.

### Runbook: the inversion (not yet run)

**Do it in the application, not by copying into the reproduction.** Copying Noor's root layout out
would drag in the design system, `globals.css`, the config module and most of `src/shared` — hours of
import-chasing to recreate a failure that already exists in place. Strip the real layout down instead;
the failing environment is the one worth bisecting.

It only yields information with `cacheComponents` **off**. With the flag on, every observation is
already explained by the reproduced Next bug, so there is no anomaly to bisect. That makes step 0
unavoidable.

```
0. Re-apply option B (~13 sites). Method that worked: extract tags from the existing
   cacheTag() calls rather than retyping them; brace-match to find bodies, never regex;
   back the files up first; verify every tag by hand afterwards.
1. Add back the probe route src/app/bisect/page.tsx — <Suspense> → async child awaiting
   searchParams → a client component (AutoSubmit is convenient: it sets data-enhanced).
2. Build, serve, confirm the probe FAILS. This is the milestone four rounds of guessing
   never reached; without it there is nothing to bisect.
3. Strip src/app/layout.tsx to <html><body>{children}</body></html>. Rebuild. Measure.
     - hydrates  → the cause is in the layout: restore halves until it fails again
     - still fails → the cause is not the layout. Next: strip (discovery)/layout.tsx,
       then proxy.ts's matcher, then instrumentation.ts.
4. Revert option B once the cause is known — the same care as step 0.
```

Each step is one build plus one browser measurement. Expect the answer inside six.

**Measurement, so it is not re-derived:** load the route, wait ~7s, then check
`Object.keys(el).some(k => k.startsWith('__reactFiber$'))` on a node inside the boundary. Presence in
the DOM proves nothing — the failing content is always present, stranded in a `div[id^="S:"][hidden]`.

### The inversion was run. Two independent bugs, both now located.

All measured in one build with `cacheComponents` **off**:

| route / shape                                                                      | result       |
| ---------------------------------------------------------------------------------- | ------------ |
| `/bisect` — root layout, trivial probe                                             | **hydrates** |
| `/bisect2` — `(discovery)` layout, trivial probe                                   | **hydrates** |
| `/scholars` — real page                                                            | **fails**    |
| `/scholars` — `SearchResults` swapped for the trivial probe                        | **hydrates** |
| `/scholars` — `SearchResults` keeps every await, render tree swapped for the probe | **fails**    |

Read together: with the flag off, neither layout, nor the page shell (`generateMetadata`, JSON-LD,
hero, `HeroSearch`), nor **any component `SearchResults` renders** is responsible. The last row
isolates it to the **awaits**, and the probe printed real data (`8 scholars · 8 items · 0 filters`),
so the queries themselves succeed — it is hydration that does not.

`SearchResults` awaits four things. `parseSearchParams(await searchParams)` is exonerated: the
trivial probe awaits exactly that and hydrates. `getCityBySlug()` is not called without a city
filter. That leaves **`getCatalogue()` and `searchScholars()`** — and the difference between them and
every query that works elsewhere is worth looking at first: both are called from inside the boundary,
and `searchScholars()` is the only one of the thirteen with **no `'use cache'` directive at all**.

**Next, and it is small:** with option B applied, remove the `getCatalogue()` await, measure; then
restore it and remove `searchScholars()`, measure. One of the two will hydrate. Two builds.

### Found: `searchScholars()`

Two probe routes, one build, `cacheComponents` off. Each awaits `searchParams` plus exactly one of the
two remaining candidates, then renders the same trivial client component:

| route  | awaits                              | result                                       |
| ------ | ----------------------------------- | -------------------------------------------- |
| `/srA` | `searchParams` + `getCatalogue()`   | **hydrates**                                 |
| `/srB` | `searchParams` + `searchScholars()` | **fails** — stranded, `autoSubmitRan: false` |

**`searchScholars()` is the cause of the flag-off failure.** Nothing else on the page, in either
layout, or in any component `SearchResults` renders.

What distinguishes it from the twelve queries that work: it is the **only one with no `'use cache'`
directive**, so it is an uncached read — and it is called from inside a `<Suspense>` boundary. It also
awaits two cached reads of its own (`getCatalogue()`, and `getCityBySlug()` when a city is filtered)
_before_ its own uncached `publicDb.rpc('search_scholars', …)`, so the boundary's content depends on a
cached→uncached chain rather than a single read.

**Tested: caching it does not fix it.** `searchScholars()` was wrapped in `cached()` (the option-B
equivalent of `'use cache'`; the directive itself needs the flag) with `revalidate: LIFE.minutes` and
the `scholars` tag. Build clean, results correct — and `/scholars` fails exactly as before:

```
flag OFF · searchScholars wrapped in cached()
sidebarVisible false · autoSubmitRan false · sortSelectHydrated false · stuck 1
```

So the trigger is **not** "an uncached read inside a boundary". That leaves the second candidate named
above, now the only one standing: `searchScholars()` awaits `getCatalogue()` internally, so caching it
produced a **`cached()` call nested inside another `cached()` call** — i.e. nested `unstable_cache`.
`/srA` proved `getCatalogue()` alone is fine; `/srB` proved `searchScholars()` alone is not; and the
one structural difference between them is that nesting.

**Tested: nested cached reads are not the cause either.** `getCatalogue()` was hoisted out of
`searchScholars()` and passed in as a parameter, leaving no `cached()` call inside another. Build
clean, results correct, `/scholars` fails identically:

```
flag OFF · getCatalogue hoisted out (no nested cached calls)
sidebarVisible false · autoSubmitRan false · sortSelectHydrated false · stuck 1
```

**The hoist was kept** — it removes a duplicate identical read on every request, which was worth doing
independently of the bug and is the one lasting improvement to come out of this thread.

### Three explanations eliminated; a fourth to test

| why `searchScholars` might be special                            | verdict                         |
| ---------------------------------------------------------------- | ------------------------------- |
| it is an uncached read inside the boundary                       | ✗ caching it changed nothing    |
| it nests a cached read inside another                            | ✗ hoisting changed nothing      |
| its argument is a twenty-field object, keyed by `JSON.stringify` | untested                        |
| **it is simply slower — a heavier RPC than `getCatalogue()`**    | untested, and now the strongest |

The last row deserves to go first, because it explains the `/srA` vs `/srB` split without appealing to
anything about caching at all. `getCatalogue()` is a handful of small reference reads; `searchScholars()`
is a twenty-parameter ranked RPC over the whole scholars table. If the trigger is **how long the
boundary takes to resolve** rather than what it awaits, every result in this ADR still holds — and it
would explain why three plausible structural theories all came back negative.

**Tested, and the control failed.** Two probes were built, identical but for a delay: `/srT0` with
`await new Promise((r) => setTimeout(r, 0))` and `/srT500` with 500 ms, both awaiting `searchParams`
and `getCatalogue()` — the exact shape of `/srA`, which hydrates.

```
/srT0 — delay 0ms:  visible false · autoSubmitRan false
```

**Zero milliseconds is enough to break it.** So it is not duration. What `setTimeout(0)` adds over
`/srA` is not time — it is a **macrotask**: an await that yields to the event loop rather than
resolving on the microtask queue.

### A theory that finally fits every measurement

| probe                                        | what its awaits resolve from       | result    |
| -------------------------------------------- | ---------------------------------- | --------- |
| `/srA` — `getCatalogue()`                    | `unstable_cache` **hit** (no I/O)  | hydrates  |
| `/srT0` — `getCatalogue()` + `setTimeout(0)` | a macrotask                        | **fails** |
| `/srB` — `searchScholars()`                  | real Postgres RPC over the network | **fails** |
| `/scholars` — `SearchResults`                | same RPC                           | **fails** |
| `/bisect`, `/bisect2` — `searchParams` only  | already-resolved promise           | hydrates  |

**A boundary whose awaits all settle without yielding to the event loop hydrates; one that performs
real async I/O does not.** That covers every result in this document, including the three structural
theories that came back negative — caching, nesting and argument shape were never the variable.

### This invalidates one earlier conclusion

"Caching `searchScholars()` does not fix it" was measured on a **single page load against a cold
cache** — where the first request is necessarily a cache _miss_, i.e. real I/O, i.e. expected to fail
under this theory. That measurement did not test what it claimed to.

**Re-tested, and the theory is refuted too.** `searchScholars()` wrapped in `cached()`, the cache
warmed with three server-side loads (169 ms → 11 ms, so the cache demonstrably engaged), then measured:

```
flag OFF · searchScholars cached · WARM
sidebarVisible false · autoSubmitRan false · sortSelectHydrated false · stuck 1
```

A warm cache means no I/O on that request, which the macrotask theory predicted would hydrate. It did
not. So that theory joins the other four.

### Stop here and report upstream

Five explanations have now been eliminated by measurement — uncached reads, nested caches, argument
shape, duration, and cold-cache I/O — along with the layouts, the page shell, every component
`SearchResults` renders, and four global concerns (CSP, `next-themes`, `next/font`, an async proxy).
Each round costs a full option-B migration, a build, and a browser measurement, and each has produced a
negative.

That pattern is the signal: **single-variable guessing has stopped paying.** What is left is a
framework-level defect whose mechanism is not visible from the outside, and the right move is no longer
to narrow it here but to hand it to people who can read React's streaming internals.

**What to send.** The `cacheComponents`-on bug is already reproducible in a bare Next app —
`scratchpad/repro` has seven pages isolating it, it is present in `16.2.12` and in
`16.3.0-canary.97`, and the rule is crisp: _one `<Suspense>` boundary whose subtree contains an async
server component prevents hydration of every boundary on the page._ That alone is a complete, valuable
bug report. File it.

The flag-**off** failure is not yet reproducible outside this application, and that is precisely what
makes it unsuitable for further guesswork and unsuitable for a report. If it needs pursuing, the only
approach left with a bounded cost is to keep deleting from a failing `/scholars` — not adding to a
passing probe — until the reproduction inverts.

### What to do about the product meanwhile

`/scholars` is the one broken surface: the filter sidebar is absent and sort does nothing. Everything
else works, and both previously-broken boundaries (`/login`, the enquiry form) are fixed and verified.

The pragmatic options, in order of how much they cost:

1. **Ship without the sidebar.** Browse still lists and ranks scholars; filtering is reachable only
   via URL. Honest, ugly, and available today.
2. **Fetch results client-side** on `/scholars` only. Costs server-rendered HTML on one listing page;
   profiles remain server-rendered and are the pages that matter for search traffic.
3. **Wait for an upstream fix**, having filed the report above.

Option 2 is the one I would choose if this had to ship this month.

### Option 2 was attempted and reverted

Built: `/api/search` (a route handler wrapping the same `searchScholars` call, so no new access path
and the same RLS/TS-1/TS-2 guarantees) and `ResultsClient`, a client component reading
`useSearchParams()` and fetching from it. The page awaited only `getCatalogue()` — a cached read — and
put the client component directly inside the boundary: the shape `/mitigation` and `/two-client` both
proved hydrates.

It made `/scholars` **worse**. The subtree was stranded exactly as before, and because the results now
depended on a client fetch that never ran, the page rendered **zero cards** — where previously it at
least listed and ranked scholars. Reverted.

So the rule "a client component directly inside a boundary hydrates" does not transfer to this page
either. That is the sixth prediction from the reproduction to fail on `/scholars`, and it is decisive
about method: **this page must be diagnosed before it is modified.** Nothing derived from the
reproduction has held here, and every fix attempt has cost a regression.

Two smaller findings from the attempt, both worth keeping in mind:

- `no-results.tsx` imports `countScholars` as a **value**, so it cannot be rendered from any client
  component — a value import from `queries.ts` pulls a `'use cache'` module into the client graph and
  the build rejects it. Any future client-side results view needs `/api/search` to return the
  recovery counts instead.
- The `getCatalogue()` hoist out of `searchScholars()` survives from this thread and is worth keeping:
  it removed a duplicate identical read on every request.

### Option 1 was applied — and revealed that the page is far more broken than logged

The dead chrome was removed (sidebar, sort, mobile sheet), the grid collapsed to one column, and the
skeleton re-matched. Build and tests clean. Then measured in a browser:

```
/scholars?title=hafiz  ·  cardsVisible: 0
```

**No results are visible either.** Not the sidebar only — the entire `SearchResults` output. Everything
inside that boundary is stranded, cards included.

Every earlier statement in this document that `/scholars` "renders results with a missing sidebar" was
wrong, and wrong for a specific, embarrassing reason: it was verified with `curl | grep '8 scholars'`.
The string is in the HTML. The HTML is in a `div[hidden]`. **That is precisely the mistake AGENTS.md
warns about in its own words — "assert visibility with `offsetParent`, never with text" — written after
M7 found two invisible home-page sections the same way.** Applied to the layout probes and skipped for
the page itself.

So the real state of browse: a hero and a working search box, and **nothing below it**. Not a degraded
page — an empty one.

That changes the priority. This is not "ship without filters", it is "the browse page does not work",
and it outranks everything else outstanding. The option 1 change is kept because removing markup that
cannot reach the DOM is still right, but it does **not** deliver a usable page and must not be recorded
as if it did.

### Deletion round 1: JSON-LD eliminated

The lead came from a dev-server warning first seen in M7 and never followed up: _"Encountered a script
tag while rendering React component. Scripts inside React components are never executed when rendering
on the client."_ `/scholars` renders JSON-LD as `<script dangerouslySetInnerHTML>` inside its component
tree; `/bisect2`, which hydrates, does not.

Two routes in `(discovery)`, identical but for that script, each with a client component inside a
`<Suspense>` boundary, flag **on**:

| route    | difference                    | result   |
| -------- | ----------------------------- | -------- |
| `/nojld` | control                       | HYDRATED |
| `/jld`   | one inline JSON-LD `<script>` | HYDRATED |

Not the trigger. The warning is real but benign here.

**What that leaves for `/scholars`.** A client child inside a boundary hydrates on `/nojld`, `/jld`,
`/bisect`, `/bisect2` and `/mitigation` — and did not when it was `ResultsClient` on the real page. The
untested differences are now few:

1. the hero `<section>` above the boundary, containing `HeroSearch` (itself a hydrating client component);
2. `generateMetadata` on the route;
3. `SearchResultsSkeleton` as the fallback rather than a `<p>` — a fallback that imports
   `ScholarCardSkeleton`, and therefore pulls a component-heavy subtree into the boundary's fallback.

(3) is the one I would test first and has not been considered until now: every probe that hydrates uses
a trivial `<p>loading…</p>` fallback, and every failing case on this page uses a rich skeleton. A
fallback is rendered _by the boundary_, so its content is part of the boundary's own work.

**Method note for whoever continues:** restore the option-2 `ResultsClient` (it is in git history via
this ADR's description, or rebuild it — 60 lines), confirm it fails, then delete these three one at a
time. Do not test them by adding to a passing probe; that approach has now failed six times because the
probe never reproduces this page.

**Recommendation:** treat `/scholars` as down. The next session should verify that claim first — load
it and count `offsetParent`-visible cards — and then diagnose by deletion from the failing page, per
the runbook. Do not ship browse in this state.

**Superseded recommendation: option 1** — ship browse without the sidebar, filters reachable by URL —
until the flag-off cause is identified by deletion from a failing `/scholars`. Option 2 is not
available while the boundary strands regardless of what is inside it.

Every measurement in this ADR was a single cold load. That is a flaw in the method, not just in that
one conclusion, and any result here that depended on a first request should be re-checked against a
second.

Caching a paginated, twenty-parameter search needs thought about key cardinality before it ships —
`unstable_cache` keys on the argument list, and every filter permutation becomes an entry. A short
revalidate window and the existing `scholars` tag are probably right; unbounded caching is not.

### A correction to the flag-on bisect above

The earlier conclusion "nothing inside `SearchResults` is the cause" came from a flag-**on** test, in a
state where _every_ boundary fails. It could not distinguish anything, and reading a null result as a
positive one sent three subsequent attempts at the wrong layer. Bisect only in a state where the
control case passes.

### Do the inversion

1. Copy Noor's real `src/app/layout.tsx` into the reproduction with everything it imports —
   `SiteHeader`, `SiteFooter`, `<Toaster>`, the skip link, `globals.css` and its Tailwind directives.
   Add `src/app/(discovery)/layout.tsx` too if the first copy still passes.
2. Confirm the probe **fails**. Until something fails in the reproduction there is nothing to bisect,
   and that confirmation is the only real milestone left.
3. Then delete, halving each time. A handful of builds locates it, and unlike adding candidates it
   cannot miss an interaction between two of them.

If the whole layout copies across and the probe _still_ hydrates, the difference is not in the layout
at all, and the next thing to copy is the route itself — `(discovery)/scholars/page.tsx` with its
`generateMetadata` — since `/bisect` shares the root layout but not the route's own config.

A caution learned the hard way this session: the reproduction has now correctly predicted the
flag-**on** behaviour every time and mispredicted the flag-**off** behaviour every time. Until the
second cause is found, treat any flag-off conclusion drawn from the reproduction as unverified, and
measure it on the real application before acting.

**Stop predicting and start bisecting the page itself.** The next step is to reduce `/scholars`
directly — remove the JSON-LD script, then `HeroSearch`, then the mobile sheet, then the pagination —
rebuilding and re-measuring at each step until the sidebar appears. That identifies the real trigger
in the one place it demonstrably exists. Extrapolating from a scratch app has now cost three attempts
and two regressions.

**State:** option B is currently applied (flag off, `unstable_cache` in place, all tags preserved,
build and tests green). It achieved nothing measurable and costs PPR and the static shells, so it
should be reverted once someone has the context to do it carefully — the previous reverse-transform
corrupted two files and silently changed a cache tag.

### What this means for the remaining work

A page is fixed only when **every** boundary on it is free of async server children. Half-migrating a
page is a regression. So each page must be done in one pass:

- `/scholars` — three boundaries to move together: the filter sidebar, the results header
  (`SortSelect`, `MobileFilterSheet`), and the results list. Only the card list is genuinely
  non-interactive, so the shape is: interactive controls as client components reading
  `useSearchParams()`, and the list either client-fetched or accepted as non-interactive.
- `/` — three boundaries containing `CountUp`; all three, or none.
- `/dashboard/*`, `/admin/*`, `/onboarding/*` — one boundary each, so no coordination problem, but
  each awaits `requireUser`/`requireStaff` and that await is load-bearing.

And it explains why `/login` and `/scholars/[slug]` succeeded: each had exactly one boundary, and in
both cases the async dependency could be removed outright rather than relocated.

## The decision this forces

Two ways out, and it is no longer a small choice.

**A. Keep `cacheComponents`, restructure every boundary.** Move each async read above its boundary or
into a client component. Roughly a dozen sites, each needing its own thought about what stays
streamed. Keeps PPR, static shells and the M7 performance work; leaves the app one careless
`async`-inside-`Suspense` away from silently inert controls, forever, with no lint rule to catch it.

**B. Turn `cacheComponents` off.** One line. The reproduction shows everything hydrates immediately
with the flag absent. Costs the static shells and PPR, so LCP regresses and ADR-001 needs revisiting —
`'use cache'`, `cacheLife` and `cacheTag` all become no-ops or errors and the caching layer needs
rebuilding on `revalidate`/`unstable_cache` equivalents. Large, but mechanical and permanent.

My recommendation is **B for the launch, A later** if the flag matures. A working filter panel and a
submittable enquiry form are worth more than a fast first paint of a page whose controls do nothing.
But this is a large architectural reversal that undoes deliberate choices from M0 onward, so it is
the owner's call, not mine — which is why this ADR stops here rather than acting.

## Why this was not caught earlier

Every previous browser check asked whether content was _present_. Presence is not interactivity, and
in this app the two came apart. The M7 lesson was "assert visibility with `offsetParent`, not text";
this one extends it: **assert that controls work, not that they are on the page.**

---

## Addendum — what the fix un-blocked, and two defects it exposed

Restoring the filter panel put 40 form controls back on `/scholars` and immediately
failed the accessibility gate, which had been passing only because the markup was
absent. Both failures were real and pre-existing, not caused by the reveal fix:

- **`--muted-foreground` was sand-500: 3.40:1 on the page, 3.22:1 on a sunken
  surface.** axe found 41 failing nodes in the filter panel. Worse,
  `tests/unit/contrast.test.ts` _asserted_ the 3:1 large-text threshold for this
  token — the allowance was the defect. It is sand-600 (5.34:1) now and the test
  holds it to 4.5:1 on every light surface it is used on.
- **The verified badge drew `--accent-text` (gold-700) on `--accent-subtle`
  (gold-100): 4.43:1.** The test checked gold-800 on gold-100 and passed, so it
  was measuring a pairing the component did not use. Added `--accent-on-subtle`
  (gold-800 on light, gold-200 on Layl) and pointed the badge at it.

Public routes are now at zero violations in both themes.

### One measurement trap worth recording

Auditing Layl by calling `axe.run()`, toggling `.dark`, and calling `axe.run()`
again reported **31 contrast failures that do not exist**: axe caches its style
snapshot, so the second run compared the light theme's foregrounds against the
dark theme's backgrounds. Confirmed by reading `getComputedStyle` directly — the
token does flip, `lab(44.4%)` → `lab(67.7%)`. Set `localStorage.theme` and reload
instead, one axe run per load.

### Still open, deliberately not fixed here

`GeometricPattern` derives its SVG `<pattern>` id from `motif` and `scale`, so two
instances with the same props emit the same id — `noor-pattern-rosette8-44` is
duplicated on some routes. It is a server component, so `useId()` is unavailable,
and identical props produce byte-identical `<pattern>` definitions, so `url(#id)`
resolves correctly and axe does not flag it (it is neither `duplicate-id-active`
nor `duplicate-id-aria`). The cost is HTML validity only. Fixing it properly needs
a decision about deterministic id generation in RSC; it should not be papered over
with a caller-supplied suffix that will be forgotten.
