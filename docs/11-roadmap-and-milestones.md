# Noor — Development Roadmap & Milestones

Sequencing principle: **build the trust rail before the marketplace**, and **supply before demand**.
A directory with demand and no verified supply burns its launch. Every milestone ends in a demoable,
deployed state — no milestone is "half a feature across three surfaces".

Estimates assume one senior full-stack engineer. Parallelisable work is marked ⇉.

---

## M0 — Foundation _(week 1)_

Design system and data layer, in that order, because every later milestone consumes both.

- [ ] Next.js 15 + React 19 + TS strict; ESLint boundary rules; Prettier; Husky
- [ ] Tailwind v4 `@theme` tokens (OKLCH), semantic layer, light + Layl
- [ ] Fonts via `next/font`; fluid type scale
- [ ] shadcn/ui installed and re-skinned
- [ ] Islamic primitives: `Arch`, `GeometricPattern`, `Muqarnas`, `GoldRule`, `ArabicQuote`, `SanadBadge`
- [ ] Motion system + reduced-motion guards
- [ ] ⇉ Supabase local stack; migrations 0001–0009; RLS; seed (countries/states/cities/languages/services)
- [ ] ⇉ Generated `types/database.ts`; pgTAP RLS-coverage + ranking-neutrality tests
- [ ] CI: typecheck · lint · unit · pgTAP · axe · Lighthouse budget

**Exit:** a `/kitchen-sink` route renders every primitive in both themes; `supabase db reset` seeds
cleanly; CI green.

## M1 — Marketing surface _(week 2)_

- [ ] `SiteHeader` (glass → solid on scroll), `SiteFooter` with Hijri date
- [ ] Home: hero + arch composition + āyah, hero search, trust strip counters, how-it-works,
      featured scholars, popular cities, testimonials, FAQ, CTA band
- [ ] About · Contact (rate-limited + Turnstile) · FAQ · Pricing · Privacy · Terms · 404 · 403
- [ ] `Reveal` / `Stagger` / `CountUp` / `PageTransition` applied
- [ ] Metadata, OG, robots, base sitemap

**Exit:** Lighthouse mobile ≥95 on `/`; zero axe violations; LCP ≤2.0s throttled.

## M2 — Discovery _(weeks 3–4)_

- [ ] `search_scholars()` wired to a searchParams codec (URL is the state)
- [ ] Browse page: server-rendered results, full filter set, sort, grid/list, real pagination
- [ ] Mobile filter sheet; active-filter chips; recovery-oriented empty state
- [ ] Scholar profile: hero, credentials, services, availability, video facade, reviews, similar
- [ ] City and city×category SEO pages; interlinking; JSON-LD (`Person`, `Service`, `BreadcrumbList`)
- [ ] ISR + tag revalidation; dynamic OG per scholar; sitemap chunking
- [ ] Skeletons for every list surface

**Exit:** 50 seeded scholars discoverable by every filter; profile pages indexable and valid in the Rich
Results test; back/forward and shared URLs restore exact result state.

## M3 — Identity _(week 5)_

- [ ] Email OTP + Google OAuth; `OtpInput`; callback handler with open-redirect guard
- [ ] Access-token hook; role claim; middleware gating; `requireUser` / `requireRole`
- [ ] `createAction()` wrapper: auth → role → Turnstile → Zod → rate limit → audit
- [ ] Postgres rate limiter behind the `RateLimiter` interface
- [ ] Role chooser; post-auth routing with intent preservation

**Exit:** every threat-model row in `09-auth-flow.md` §9 has a passing test; unauthenticated access to
`/dashboard` and `/admin` blocked at all three layers.

## M4 — Supply: scholar onboarding _(weeks 6–7)_

- [ ] 8-step wizard, autosave per step, resumable from any device
- [ ] Avatar upload with client-side crop + compress
- [ ] Document upload via signed URL to the private bucket
- [ ] Weighted completion meter + next-best-action
- [ ] Publish / unlist toggle with cache purge
- [ ] Dashboard shell + overview + profile editor (step components reused, not duplicated)

**Exit:** a scholar goes signup → published profile on a real phone in <15 min; dropping at any step and
returning tomorrow resumes exactly there.

## M5 — Trust rail: verification + bookings _(weeks 8–9)_

- [ ] Verification submission; admin queue; one-screen adjudication; reason codes; audit trail
- [ ] `SanadBadge` with dated tooltip across all surfaces
- [ ] Enquiry composer with draft preservation across auth
- [ ] Booking state machine (trigger-enforced) + timeline + contact gating (TS-1)
- [ ] TS-2 gating on `involves_minors` services
- [ ] Scholar requests inbox; seeker enquiries view
- [ ] Admin console: users, scholars, bookings, analytics

**Exit:** end-to-end Playwright — search → enquire → accept → confirm → complete; an illegal transition
is rejected by the database, not just the UI.

## M6 — Loop closure: reviews, messaging, notifications _(weeks 10–11)_

- [ ] Outcome-bound reviews, multi-dimension ratings, scholar reply, aggregate triggers
- [ ] Realtime conversations, pre-acceptance redaction, unread counts
- [ ] Notification centre (realtime) + React Email templates via Resend
- [ ] Moderation queue; safeguarding partition; suspension with global sign-out
- [x] Bookmarks, saved searches — saved searches with daily new-match alerts landed with 0048
- [ ] Layl dark mode across every surface
- [ ] Sentry + typed analytics events
- [ ] Full Playwright suite on the five critical journeys

**Exit:** all five E2E journeys green; `AggregateRating` JSON-LD live above the review-count floor.

## M7 — Polish & delight _(week 12)_

- [ ] Prayer-times widget (user-selectable calculation method + Hanafi/Shafi'i Asr), Hijri date,
      Ramadan countdown, sourced quote rotator
- [ ] PDF résumé export
- [ ] Recurring engagements; `.ics` export; document-expiry re-verification
- [ ] Micro-interaction pass; motion audit; perf pass (bundle analysis, image audit)
- [ ] Accessibility audit with a screen-reader user; keyboard-only walkthrough
- [ ] Load test on search; index tuning from real `pg_stat_statements`

**Exit:** all quality bars in `01-prd.md` §7 met on production hardware.

## M8 — Launch _(week 13)_

- [ ] Seed 3 launch cities depth-first (Hyderabad, Lucknow, Delhi) — concierge-onboard 100 scholars
- [ ] Legal: ToS, privacy policy, safeguarding policy, data-deletion process
- [ ] Runbooks: verification SLA, moderation escalation, incident response
- [ ] Staging soak; production deploy; monitoring + alerting; backup/restore drill (tested, not assumed)
- [ ] Soft launch to 3 partner masjids; instrument everything; iterate for 2 weeks before publicising

---

## Status

| M   | Theme        | Status                                                              |
| --- | ------------ | ------------------------------------------------------------------- |
| M0  | Foundation   | ✅ Done — tokens, Islamic primitives, motion, contrast gate         |
| M0b | Database     | ✅ Done — 16 migrations, seed, generated types                      |
| M1  | Marketing    | ✅ Done — home, about, faq, pricing, legal, 404/403                 |
| M2  | Discovery    | ✅ Done — search, filters, profiles, city SEO pages                 |
| M3  | Identity     | ✅ Done — OTP + OAuth, action wrapper, rate limiter, proxy gating   |
| M4  | Supply       | ✅ Done — 8-step wizard, autosave, documents, publish toggle        |
| M5  | Trust rail   | ✅ Done — verification queue, booking lifecycle, contact gating     |
| M6  | Loop closure | ◑ Mostly done — reviews, messaging, notifications, moderation       |
| M7  | Polish       | ✅ Done — utilities, a11y, bundle, search perf, résumé, .ics, decay |
| M8  | Launch       | ◑ Engineering done — CSP, boot checks, erasure, runbooks, drill     |
| M9  | Two-sided    | ✅ Done — request board, seeker onboarding, dashboard shell, admin  |

**Test coverage at end of M9:** 206 Vitest · 181 pgTAP across 15 files.

### What M9 did

The product had one direction of travel: a seeker found a scholar and enquired. M9 added the other —
a seeker posts what they need and scholars reply — and, in doing so, finished several things that had
been sitting half-built since the milestone that named them.

**The request board.** `requests`, `request_services`, `request_applications`, and the anonymised
`browse_requests()` / `request_detail()` read path whose composite return type cannot express a
seeker's contact details. Rationale and the rejected alternative are in ADR-004; the schema is
`docs/04-data-model.md` §15.

**Two doors at the front.** `/join` asks "teach or learn?" _before_ the account exists, so a teacher's
first screen after signing in is their own profile rather than a generic empty state. Seekers get an
onboarding of their own for the first time — `selectRole('seeker')` used to set `onboarded_at` and
drop them on `/scholars`, so we never learned their city and could not show them one relevant teacher.

**A dashboard that has navigation.** `(dashboard)/layout.tsx` was `PublicShell` plus a comment saying
the real shell arrived in M4. It did not, and the consequence was that `/dashboard/requests`,
`/dashboard/reviews/new` and `/dashboard/settings` had no link pointing at them from anywhere in the
product — reachable only by typing the URL. The same failure had already happened once with the admin
console (see the note in `app/(admin)/admin/page.tsx`). Both now share one role-derived sidebar.

**Three features that existed only in the schema.** `bookmarks` had a correct RLS policy and grant
since migration 0005 and zero code references — saved profiles now work. `sonner` had been a
dependency since M0 and was never mounted, so every action reported failure as a sentence next to a
button that had often scrolled away. And messaging had threads but no inbox: they were reachable only
from inside a booking's detail page.

**One real bug, found by writing the inbox.** `sendMessage` interpolated `conversation.booking_id`
into the notification URL unconditionally. A conversation now belongs to a booking _or_ an
application, so every notification from the request rail would have linked to
`/dashboard/requests/null`.

### What M7 did

- **Islamic utilities** — prayer times (`adhan`, 12 calculation methods, Hanafi/Shafi‘i
  Asr, city-based location with real PostGIS coordinates), Hijri date, Ramadan countdown,
  and a referenced daily āyah. All on the home page below the marketplace content.
- **Accessibility audit** — axe-core 4.12 against `/`, `/scholars`, `/scholars/[slug]`,
  `/login`, `/kitchen-sink` with the wcag2a/2aa/21a/21aa/best-practice rule sets.
  **All five now report zero violations.** (The signed-in surfaces were audited later,
  in M11 — see "Still open after M7" below, which now records the result.) Three real defects were found and fixed:
  - `aria-label` on role-less `<span>`/`<div>` in `CountUp` and two star-rating
    blocks. ARIA forbids naming a generic element, so the label was discarded —
    and with `aria-hidden` on the visible content, every home-page statistic and
    every rating announced as _nothing_. Star markup is now one `StarRating`
    component so there is no third copy to get wrong.
  - `/scholars` had two `<h2>`s before its `<h1>`, and the `<h1>` was the result
    count. Now h1 → h2 → h3, which also closed the `heading-order` skip.
  - The auth layout left the wordmark and the du‘ā outside every landmark.
- **Focus indicator** — the global `:focus-visible` rule reached past the semantic
  layer to a raw ramp step, and emerald-500 cleared WCAG 2.4.11 on the sunken
  panel by 0.05. There is now a theme-aware `--focus-ring` (emerald-600 light /
  emerald-300 Layl) with six tests measuring it against every surface it lands on.
- **Bundle pass** — the home page shipped 984 KB of JS, `/faq` 826 KB, both
  including the full Supabase browser client. See the note below.
- **Search performance** — a 20 000-scholar load test found the browse page taking
  **12.4 seconds**. Now **30 ms**. See "The 12-second browse page" below.
- **Printable résumé** — `/scholars/[slug]/resume`, a document-shaped view plus print
  CSS. No PDF library: the browser's own print pipeline produces the file, which keeps
  Arabic shaping correct (`@react-pdf/renderer` does not shape Arabic) and reuses the real
  design tokens. Contact details are absent by construction — it reads the same public
  projection the profile does (TS-1).
- **`.ics` export** — `/api/bookings/[id]/calendar`, gated by RLS rather than by a rule of
  its own, and offered only from `accepted` onward when a date actually exists. RFC 5545 is
  fussy in ways that fail silently, so folding (75 **octets**, never splitting a multi-byte
  glyph), CRLF, escaping and UTC conversion are all unit-tested — 26 tests.
- **Recurring engagements** — a weekly pattern on the booking (`recurs_weekly_on`,
  `recurs_until`), rendered into the export as an `RRULE`. See docs/04 §13.
- **Verification decay** — documents expire, so badges do too. Warn at 30 days, downgrade
  after, both from a nightly cron. See docs/04 §12.
- **Motion audit** — the only `motion/react` use outside `src/shared/motion/` is the
  header's scroll _observer_, which drives a CSS transition rather than animating anything;
  the global `prefers-reduced-motion` block and `motion-reduce:after:hidden` on the skeleton
  cover the rest. No changes needed.

### What M8 did

The launch milestone's ops half — recruiting scholars, the partner-masjid soft launch, the production
deploy — is not engineering work. Everything that has to be _true before_ those happen is:

- **A Content-Security-Policy, where there was none.** `next.config.ts` carried a comment claiming
  CSP was set per-request in `proxy.ts`. It never was; the app shipped no policy at all, on any
  route. Now enforced on every response including the proxy's own redirects and the `/403` rewrite.
  No nonce — Next requires dynamic rendering for those, which would undo Cache Components
  everywhere. The reasoning and what the policy still buys are in **ADR-002**.
- **The app refuses to boot misconfigured.** Each secret already failed closed at first _use_, which
  means a user finds it. `NEXT_PUBLIC_SITE_URL` didn't even do that — absent, it silently fell back
  to `http://localhost:3000` and put localhost in every canonical tag, OpenGraph URL, sitemap entry
  and calendar link. `src/instrumentation.ts` now fails the deploy instead, naming every problem at
  once. Verified by booting a build with a bad config: it refuses, and Vercel keeps the previous
  deployment serving.
- **Account erasure**, which `profiles.deleted_at` had been waiting for since 0002. See below.
- **Safeguarding policy** at `/safeguarding`, replacing a footer link that pointed at a fragment.
- **A health endpoint** that touches Postgres, returns 503 when it can't, and reveals nothing else.
- **Runbooks** (`docs/12-runbooks.md`) for verification SLA, moderation and safeguarding escalation,
  incident response, backup/restore, email triage, and a pre-launch checklist.
- **Transactional email** — the oldest deferred item, open since M6. Built as an **outbox**: a
  trigger on `notifications` commits a row in the same transaction, and a five-minute cron drains it.
  That collapses seven call sites to one trigger, keeps network I/O out of the request path, survives
  a Resend outage, and is testable in pgTAP without a network. `message` is throttled to one email
  per recipient per half hour; erased, suspended and opted-out accounts are never queued. See
  docs/04 §14.
- **The Turnstile widget**, which turned out to be a launch blocker rather than a loose end. The
  server half has failed closed since M3: with a secret configured and no token supplied it rejects
  the request. Nothing ever rendered a challenge, so a _correctly configured_ production deployment
  would have refused every sign-in — the bot check was not missing, it was total. The widget now
  renders, resets between sends (a token is single-use, so "send a new code" would otherwise replay
  a spent one), and renders nothing at all without a site key so a fresh clone still works. The boot
  check now treats a secret key with no site key as an **error**: it is the configuration that looks
  correct from the outside and takes sign-in down.

### Erasure has two failure modes, not one

The obvious one is that personal data survives a deletion request. The other is that too much is
destroyed — and the schema made that the _default_ outcome: `reviews.author_id` and
`bookings.seeker_id` are `ON DELETE CASCADE`, so deleting a profile row would take with it every
review that person wrote and every booking they were part of, including the scholar's side of a
completed engagement.

Two things follow, and both are deliberate:

1. Closing your account must not be a way to withdraw a one-star review of a real engagement.
2. A counterparty's record of an engagement is theirs to keep.

So erasure overwrites personal data **in place** and leaves an anonymous tombstone holding the
foreign keys — which is what a right to erasure actually asks for, not that the row number vanish.
`auth.users` is kept for the same reason and made unusable: the address is replaced with one at
`.invalid` (RFC 2606, a TLD that can never resolve), the credential destroyed, identities dropped,
account banned. Safeguarding reports are never erased on request; that carve-out is stated on both
`/safeguarding` and the deletion UI before anyone types the confirmation phrase.

`supabase/tests/account_erasure.test.sql` asserts both halves — 19 tests, and the retention half
matters most because it depends on FK rules _elsewhere_ in the schema that a future migration could
change without touching 0024.

### The 12-second browse page

A load test against 20 000 synthetic scholars — the honest way to do "index tuning", since
the seed holds eight — found `search_scholars()` taking **12.4 s** and reading **13.1 million
buffers** to return 24 rows.

Two wrong diagnoses came first, and both are instructive:

1. _"It's the correlated `array(...)` subqueries in the SELECT list."_ They genuinely were
   running 20 008 times instead of 24, because `count(*) over ()` forces the whole matching
   set to materialise before LIMIT. Migration 0021 fixed that — and the number did not move.
2. _"Then it's the `exists` guards, or the geo predicate, or the joins."_ Every one of them
   measured fast in isolation. So did the **entire function body**, as a prepared statement:
   30 ms.

The body was never the problem. **The plan was.** A `security definer` function cannot be
inlined, so it is planned once with its arguments as placeholders. With ~20 predicates shaped
`($n is null or col = $n)` the planner multiplies their selectivities, estimates **1 row**
where 20 008 survive, and on that estimate chooses nested loops:

```
Seq Scan on profiles  (actual rows=10004 loops=20008)
Seq Scan on cities    (actual rows=16    loops=20008)
Seq Scan on states    (actual rows=6     loops=20008)
```

Three full table scans per candidate scholar. Confirmed by running the identical body both
ways: **custom plan 30 ms, generic plan 13 686 ms.** No index would have helped, which is
exactly why the first fix did nothing.

Migration 0022 moves the function to `language plpgsql`, whose plan cache keeps choosing
custom plans while they cost less than the generic one — here, ten thousand against 2.9
million, so it always will. Dynamic SQL would plan even better and would put string
concatenation in the one read path every public search goes through; not worth it.

| query                        |    before |     after |
| ---------------------------- | --------: | --------: |
| unfiltered browse (default)  | 12 423 ms | **30 ms** |
| city + verified + service    |    195 ms |  **4 ms** |
| full-text                    | 12 500 ms | **29 ms** |
| budget + period + experience |  5 105 ms | **17 ms** |
| geo radius 50 km             |    437 ms | **29 ms** |
| deep page (offset 480)       | 12 484 ms | **29 ms** |

0021 is kept: it is correct on its own terms, and it is what makes the arrays run 24 times
rather than 20 008 once the plan is sane.

### Two bugs worth remembering

**The home page was missing two whole sections, in production, silently.**
`<Suspense fallback={null}>` wrapped `Testimonials` and `CompanionSection`. Both
read only from cached queries, so neither needed a boundary; the boundaries never
resolved on the client, and because the fallback was `null` they rendered as
nothing at all — no skeleton, no gap, no console error. Testimonials had been
absent since M2 and every earlier browser check missed it, because `innerText` on
a `display:none` element falls back to `textContent`: the text-based assertions
all passed while the section was invisible. Visibility is now asserted with
`offsetParent`, not text.

**Chunking follows the module graph, not the render.** `HeaderNotifications`
returns `null` for signed-out users, but Turbopack packed `NotificationBell` into
the same shared chunk as the site header — so every visitor to every page
downloaded the Supabase realtime client. Wrapping the render site in `dynamic()`
changed nothing. Deferring the `import()` _inside_ the component was what worked:
`/faq` 826 → 584 KB, `/` 984 → 744 KB.

Deliberately still open, and tracked rather than forgotten:

- Google OAuth is wired but unverified end to end (needs real credentials).
- Turnstile verifies server-side but no widget is rendered yet (needs a site key).
- The onboarding wizard's forms were not driven through a full browser click-through;
  their actions and DB guarantees are tested.
- **Deferred out of M6**, and genuinely not done:
  - Transactional email (React Email + Resend). Notifications are in-app only.
  - Playwright E2E on the five journeys. Guarantees are covered by pgTAP instead.
  - Sentry and typed analytics events.
  - ~~Bookmarks and saved searches (schema exists, no UI).~~ **Closed.** Bookmarks shipped first;
    saved searches, with "notify me on new matches", landed with migration 0048.
  - A Layl sweep over the M4–M6 surfaces; they use semantic tokens so they
    should be correct, but nobody has looked at them in dark mode. (The M7
    companion section _was_ checked in Layl and is correct.)
- **Still open after M7:**
  - ~~Signed-in surfaces have not been through axe.~~ **Closed in M11.** Thirty
    signed-in routes were audited in **both themes** — 60 page loads: nine seeker
    routes, nine scholar routes and all twelve admin surfaces, with the
    wcag2a/2aa/21a/21aa/best-practice rule sets, one `axe.run()` per page load, axe
    served same-origin from `public/__axe.js` (deleted afterwards) and
    `--muted-foreground` asserted to resolve before any result was believed.
    **Result: 2 findings, both the same `heading-order` (moderate) on `/admin/cities`,
    both fixed** — `CityRow` used `<h3>` where the page's only `<h1>` is the header
    title, so h1 → h3 skipped a level. Re-audited: 0. The other 58 page-theme
    combinations were clean on the first run, including every contrast check, which is
    the semantic token layer doing its job.
    Not covered, and stated rather than implied: `/onboarding/**` (a wizard whose steps
    need a draft in a particular state to render), and the notification bell's _open_
    panel and the message composer in flight — an audit walks routes, not interactions,
    so a control that only exists after a click was not measured. The bell's realtime
    path was refactored for the bundle fix and typechecks, but was not exercised end to
    end with a live session.
  - Keyboard-only walkthrough was not completed: synthetic key events never
    reached the page through the automation bridge. What _was_ verified
    programmatically: no positive `tabindex` anywhere, so tab order follows DOM
    order, and one global `:focus-visible` rule covers every focusable element.
    Real hands-on-keyboard testing is still owed.

## Milestone summary

| M   | Theme        | Duration | Gate                       |
| --- | ------------ | -------- | -------------------------- |
| M0  | Foundation   | 1 wk     | Kitchen sink + green CI    |
| M1  | Marketing    | 1 wk     | Lighthouse ≥95, axe 0      |
| M2  | Discovery    | 2 wk     | Filters + SEO + ISR proven |
| M3  | Identity     | 1 wk     | Auth threat model tested   |
| M4  | Supply       | 2 wk     | <15 min mobile onboarding  |
| M5  | Trust rail   | 2 wk     | E2E booking journey        |
| M6  | Loop closure | 2 wk     | 5 E2E journeys green       |
| M7  | Polish       | 1 wk     | Quality bars met           |
| M8  | Launch       | 1 wk     | 3 cities live              |

**~13 weeks to public launch.**

## Sequencing rationale

- **Design system before pages** — retrofitting tokens across 40 components costs more than the week it
  takes to do it first.
- **Discovery (M2) before auth (M3)** — the public surface is the product's shop window and its entire
  SEO moat; it also proves the schema against real query shapes before we build on it.
- **Supply (M4) before demand loops (M5–M6)** — an empty marketplace converts nothing. Scholars must be
  onboardable before enquiries are worth soliciting.
- **Verification and bookings ship together (M5)** — a booking rail without a trust rail is exactly the
  product we said we weren't building.
- **Dark mode in M6, not M0** — it doubles the visual QA surface of every screen; doing it once, late,
  against finished designs is cheaper than maintaining it through churn.

## Deferred beyond v1 (architected for, not built)

Payments/escrow · phone OTP · Urdu/Arabic localisation + RTL · map view · institution endorsement
handshake · web push · native apps · group/madrasa accounts hiring multiple scholars.
