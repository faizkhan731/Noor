# ADR-006 — `updateTag` serves one stale response on a build-time prerender

**Status:** accepted (M10) · **Amends:** `docs/05-architecture.md` §4 (rendering & caching)

## Context

ADR-001 chose `updateTag` over `revalidateTag` for user-visible writes precisely because of its
documented read-your-writes semantic:

> the next request will wait to fetch fresh data rather than serving stale content

That is the correct semantic for "I just edited my profile", and the whole mutation layer is written
against it.

**It does not hold on a route that was prerendered at build time.** `/scholars/[slug]` has
`generateStaticParams`, so its most-visible profiles exist as build-time HTML. Measured on Next 16.2
against a production build, after a scholar posts a public reply to a review (`replyToReview`, which
calls `updateTag('scholar:<slug>')` and `updateTag('reviews:<id>')`):

| request            | what the page showed                    |
| ------------------ | --------------------------------------- |
| #1 after the write | the **build-time** prerender — no reply |
| #2 after the write | fresh — the reply is there              |

Reproduced in **three brand-new browser contexts**, so it is the server and not a client cache:
context #1 saw the old page, context #2 saw the new one. `revalidatePath('/scholars/<slug>')`
alongside the tags makes no difference — tried, measured, and removed again rather than left in as a
charm. The observable behaviour is stale-while-revalidate, which is what `revalidateTag` promises and
`updateTag` explicitly does not.

## Decision

**Accept the single stale load. Do not uncache the profile to fix it.**

The alternative is to take `getScholarReviews()` (and, for the general case, `getScholarBySlug()`)
out of `'use cache'` and stream them inside `<Suspense>`. That would make every public profile view
slower for every visitor in order to spare one person one refresh — the wrong trade on the page that
carries the LCP budget in PRD §7 and most of the organic traffic.

What is affected is narrow: the scholar who just wrote something sees the pre-write page once, on a
surface where their own dashboard already shows the new value. Every other reader of that page is by
definition arriving after request #1.

## Consequences

- **Recorded at the call site, not just here.** `src/features/reviews/actions.ts` carries the
  measurement inline, because that is where somebody will be standing when they conclude the tags are
  wrong and start deleting them.
- **The e2e spec retries across a reload** rather than asserting on the first load, and still fails
  if either tag is dropped — so the guarantee that matters (the reply _does_ reach the public
  profile) is tested, and the stale first load is not silently baked into the expectation.
- **Do not "fix" this by adding `revalidatePath`.** It was measured to change nothing, and a
  no-op left in the code reads as load-bearing to the next person.
- **This is a second symptom-level accommodation of Next 16.2 behaviour**, alongside ADR-005. Both
  should be re-measured on the next upgrade: write a review reply against a freshly built production
  server and load the profile in a new browser context. If request #1 is fresh, delete this ADR and
  the comment in `reviews/actions.ts`.

## What this does not change

`updateTag` remains the right call for user-visible writes, and `revalidateTag(tag, profile)` remains
the right call for tolerant aggregates. The rule in ADR-001 stands; this records that on prerendered
routes the first reader after a write gets `revalidateTag`'s behaviour whether we asked for it or not.
