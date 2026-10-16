# Noor — Architecture & Folder Structure

## 1. Architectural stance

**Server-first, feature-sliced, dependency-inverted at the data boundary.**

- Everything is a **React Server Component** unless it needs state, refs, effects or browser APIs.
  `'use client'` is a deliberate act with a reason, pushed to the leaves of the tree.
- **Server Actions are the only mutation path.** No API routes for app mutations; route handlers exist
  only for webhooks, OAuth callback, OG images, sitemaps and cron.
- **Features own their vertical slice** (`src/features/<name>/{components,actions,queries,schemas,types}`).
  A feature may import from `shared` and `lib`; it may **not** import from another feature. Cross-feature
  needs get promoted to `shared/`, or are passed in from `app/` as a slot.

  **Enforced by an ESLint boundary rule, not by convention** — and for eight milestones that sentence
  was false. `eslint.config.mjs` now carries two rules, because neither is sufficient alone:
  `no-restricted-imports` matches the specifier string and so covers the `@/…` alias form with no
  resolver configuration, and `import/no-restricted-paths` matches the _resolved file_ and so also
  catches `../other-feature/queries`, which no string pattern can tell apart from a legitimate
  `../queries` inside the same slice. The slice list is read from `src/features/` at config load rather
  than typed out, so a new slice is covered the moment it exists.

  Switching it on found **13 violations in 10 files**, which is the rate you would expect from a
  convention nothing checked. They are enumerated in `KNOWN_BOUNDARY_DEBT` in `eslint.config.mjs` with
  the offending import and the intended remedy for each — a register, not a silence: the rule is
  `error` everywhere else, and the list can only grow by editing that file deliberately. They divide
  into `shared/layout/*` importing `features/*` (an inversion — the shells should take the account menu
  and the notification bell as slots; `HijriDate` simply belongs in `shared/islamic/`) and
  `features/{marketing,search}` importing `features/scholars` (a missing promotion — `ScholarCard`, the
  scholar view-model type and the bookmark helper are used by three slices, which is what "shared"
  means). Both are tracked, neither is fixed here: restructuring ten files in the pass that introduces
  the rule is how a boundary change becomes an unreviewable diff.

- **The database is the security boundary.** RLS and constraints must independently reject anything the
  action layer would reject. Server actions are UX, not security.
- **URL is the state** for all public discovery. Filters, pagination and sort live in searchParams so
  results are shareable, cacheable, crawlable, and back-button correct — and so the search page ships no
  client data-fetching library at all.

### Layering (imports flow downward only)

```
app/                 routing, layouts, metadata, streaming boundaries
  └── features/      vertical slices (search, booking, verification, …)
        └── shared/  cross-feature UI + hooks + primitives
              └── lib/  framework-agnostic: supabase clients, auth, validation, utils
                    └── types/  generated DB types + domain types
```

## 2. Key decisions & rationale

| #   | Decision                                                                  | Why                                                                                                                                                                                  | Rejected alternative                                                 |
| --- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| D1  | Tailwind **v4** with CSS-first `@theme` tokens                            | One token source consumed by Tailwind, shadcn and raw CSS; no `tailwind.config.ts` drift                                                                                             | v3 + JS config — duplicated token definitions                        |
| D2  | shadcn/ui **copied in and re-skinned**, not used stock                    | Stock shadcn looks like every other 2025 SaaS; we own the files and can bake in arches/gold rules                                                                                    | A component library dependency we can't restyle deeply               |
| D3  | Hand-rolled `createAction()` (~90 LOC) over `next-safe-action`            | Zod validation + auth + rate limit + audit in one place, zero dep, full control of error shape                                                                                       | The library is fine, but this is a boundary we want to own           |
| D4  | Custom JWT claim for role                                                 | RLS reads a claim, not a table → no recursive policies, no per-row subquery                                                                                                          | `profiles.role` lookup inside every policy                           |
| D5  | `search_scholars()` RPC over PostgREST filter chains                      | 6-table filter + custom ranking; one round trip; one place to enforce TS-4                                                                                                           | Client-composed `.eq().in()` chains — unrankable, leaky              |
| D6  | Postgres full-text + trigram, no external search engine                   | Zero extra infra at our data volume (<100k scholars); upgrade path to Typesense is a swap behind `SearchRepository`                                                                  | Algolia/Typesense on day one — cost + sync complexity                |
| D7  | Postgres-backed rate limiter behind an interface                          | No Redis dependency at launch; Upstash implementation drops in when edge latency demands it                                                                                          | Upstash from day 1 — another vendor, another failure mode            |
| D8  | Email **OTP code**, not magic link                                        | Magic links break inside Gmail/Instagram/Facebook in-app browsers — a large share of this audience                                                                                   | Magic links only                                                     |
| D9  | Logical CSS properties + `dir` from day 1                                 | Urdu/Arabic RTL becomes a translation task, not a rewrite                                                                                                                            | `pl-*`/`ml-*` everywhere, retrofit later                             |
| D10 | ISR + tag revalidation on profile pages                                   | Profiles are read-heavy, write-rare; near-static delivery with instant invalidation on edit                                                                                          | Fully dynamic SSR — wasted DB reads on every crawl                   |
| D11 | Motion vocabulary in `shared/motion`, never inline variants               | Consistent easing/duration across 40+ surfaces; one place to honour `prefers-reduced-motion`                                                                                         | Ad-hoc `<motion.div>` props scattered per component                  |
| D12 | No payment rail in v1                                                     | Escrow ⇒ KYC, refunds, disputes, PCI scope we cannot staff                                                                                                                           | Razorpay at launch                                                   |
| D13 | `cacheComponents: true` (PPR) with `use cache` / `cacheLife` / `cacheTag` | Static shell ships instantly, personal islands stream — hits the LCP budget structurally. Build fails on a missing `<Suspense>`, which enforces our skeleton discipline. See ADR-001 | Next 15 ISR + `unstable_cache` (no longer the supported model in 16) |

## 3. Folder structure

```
noor/
├── docs/                                   ← this planning suite
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   │   ├── 0001_extensions_enums.sql
│   │   ├── 0002_identity_reference.sql
│   │   ├── 0003_scholars.sql
│   │   ├── 0004_bookings_reviews.sql
│   │   ├── 0005_messaging_notifications.sql
│   │   ├── 0006_rls.sql
│   │   ├── 0007_functions_triggers.sql
│   │   ├── 0008_search_rpc.sql
│   │   └── 0009_storage_buckets.sql
│   ├── seed/           { countries, states, cities, languages, services, institutions, demo }
│   └── tests/          pgTAP: rls-coverage, booking-transitions, review-integrity, ranking-neutrality
│
├── public/  fonts, patterns/*.svg, og/, icons/
│
├── src/
│   ├── app/
│   │   ├── layout.tsx  · globals.css · error.tsx · not-found.tsx
│   │   ├── (marketing)/
│   │   │   ├── page.tsx                      Home
│   │   │   ├── about|contact|faq|pricing|privacy|terms/page.tsx
│   │   │   └── become-a-scholar/page.tsx
│   │   ├── (discovery)/
│   │   │   ├── scholars/
│   │   │   │   ├── page.tsx                  Browse + filters (searchParams-driven)
│   │   │   │   ├── loading.tsx               skeleton grid
│   │   │   │   └── [slug]/
│   │   │   │       ├── page.tsx  opengraph-image.tsx  loading.tsx
│   │   │   └── [country]/[state]/[city]/
│   │   │       ├── page.tsx                  city landing (SEO)
│   │   │       └── [category]/page.tsx       city × category (SEO)
│   │   ├── (auth)/
│   │   │   ├── login|signup/page.tsx
│   │   │   ├── verify-otp/page.tsx
│   │   │   └── auth/callback/route.ts        OAuth PKCE exchange
│   │   ├── (onboarding)/onboarding/
│   │   │   ├── role/page.tsx
│   │   │   └── scholar/[step]/page.tsx
│   │   ├── (dashboard)/dashboard/
│   │   │   ├── layout.tsx                    role-aware shell
│   │   │   ├── page.tsx                      overview
│   │   │   ├── profile|requests|messages|reviews|availability|documents|
│   │   │   │   bookmarks|notifications|settings/…
│   │   ├── (admin)/admin/
│   │   │   ├── layout.tsx                    admin guard
│   │   │   ├── page.tsx                      analytics
│   │   │   └── verification|scholars|users|bookings|requests|reports|reviews|
│   │   │       messages|testimonials|cities|audit/…   all nine J3 surfaces, built
│   │   ├── api/
│   │   │   ├── webhooks/resend/route.ts
│   │   │   ├── cron/{expire-bookings,reconcile-aggregates,nudge}/route.ts
│   │   │   └── og/route.tsx
│   │   ├── sitemap.ts · robots.ts · manifest.ts
│   │
│   ├── features/
│   │   ├── auth/          { actions, schemas, components/{OtpForm,GoogleButton,RoleChooser} }
│   │   ├── scholars/      { queries, components/{ScholarCard,ProfileHero,CredentialList,…} }
│   │   ├── search/        { queries, schemas/search-params, components/{FilterPanel,SearchBar,…} }
│   │   ├── onboarding/    { actions, schemas/steps, components/{Wizard,StepShell,CompletionMeter} }
│   │   ├── booking/       { actions, queries, state-machine, components/{EnquiryForm,BookingCard,…} }
│   │   ├── verification/  { actions, queries, components/{SanadBadge,DocumentUploader,ReviewPane} }
│   │   ├── reviews/       { actions, components/{ReviewForm,ReviewList,RatingBreakdown} }
│   │   ├── messaging/     { actions, hooks/use-realtime-messages, components/{Thread,Composer} }
│   │   ├── notifications/ { actions, hooks, components/{NotificationBell,Center} }
│   │   ├── admin/         { actions, queries, components/{Queue,DataTable,StatCard} }
│   │   └── islamic/       { hijri, prayer-times, ramadan, quotes }
│   │
│   ├── shared/
│   │   ├── ui/            shadcn primitives, re-skinned (button, card, dialog, …)
│   │   ├── islamic/       Arch, GeometricPattern, Muqarnas, CrescentDivider, ArabicQuote
│   │   ├── motion/        variants.ts, Reveal, Stagger, CountUp, PageTransition
│   │   ├── layout/        SiteHeader, SiteFooter, Container, Section, PageHeader
│   │   ├── feedback/      Skeletons, EmptyState, ErrorState, Toaster
│   │   ├── forms/         Field, FormError, SubmitButton, Combobox, RangeSlider, FileDropzone
│   │   └── hooks/         use-media-query, use-debounce, use-scroll-progress, use-query-state
│   │
│   ├── lib/
│   │   ├── supabase/      client.ts · server.ts · admin.ts · middleware.ts
│   │   ├── auth/          session.ts · guards.ts · roles.ts
│   │   ├── actions/       create-action.ts · errors.ts
│   │   ├── rate-limit/    index.ts (interface) · postgres.ts · upstash.ts
│   │   ├── validation/    zod schemas shared across features
│   │   ├── seo/           metadata.ts · json-ld.ts · og.tsx
│   │   ├── format/        money.ts · date.ts · name.ts
│   │   └── utils/         cn.ts · slug.ts · assert.ts
│   │
│   ├── types/  database.ts (generated) · domain.ts · api.ts
│   ├── config/ site.ts · nav.ts · features.ts (flags) · constants.ts
│   ├── emails/ layout.tsx + 8 React Email templates
│   └── proxy.ts                            ← Next 16 renamed middleware → proxy (ADR-001)
│
├── tests/  e2e/ (Playwright) · a11y/ (axe) · unit/
└── .github/workflows/ci.yml   typecheck · lint · unit · pgTAP · axe · lighthouse-budget
```

## 4. Rendering & caching strategy

Under Cache Components (ADR-001) every route is a **static shell + streamed islands**. The table below
says which parts are cached and how they are invalidated.

| Route                        | Cached (`use cache`)                                                                        | Streams at request time                              | Invalidation                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------- |
| `/`                          | Hero, how-it-works, FAQ, featured scholars `cacheLife('hours')`, stats `cacheLife('hours')` | Header user menu (cookies)                           | `revalidateTag('featured'\|'stats','hours')`          |
| `/scholars`                  | Filter facets, city lists                                                                   | Results (depend on `searchParams`), bookmark state   | `updateTag('scholars')` on publish/unlist             |
| `/scholars/[slug]`           | Whole profile body, `cacheTag('scholar:{id}')`, `cacheLife('days')`                         | "You already enquired", bookmark, own-profile banner | `updateTag('scholar:{id}')` on any profile mutation   |
| `/[country]/[state]/[city]`  | Whole page, `cacheTag('city:{id}')`                                                         | —                                                    | `updateTag('city:{id}')`                              |
| `/dashboard/**`, `/admin/**` | Nothing — all per-user                                                                      | Everything, inside `<Suspense>`                      | n/a                                                   |
| `opengraph-image`            | Nothing — a metadata image handler is not prerendered (`ƒ` in the build output)             | The whole image                                      | CDN `s-maxage=86400`, **not** `immutable` — see below |

**The `opengraph-image` row overstated what the framework gives, and it is worth being precise about
because the correction changes the header.** Under Cache Components `robots.txt` and `sitemap.xml`
prerender — Next serialises their return value — but a metadata image handler returns a streaming
`Response` and is not evaluated at build, so it builds as `ƒ`. `next/og` also ships
`cache-control: public, max-age=0, must-revalidate`, i.e. nothing cached anywhere. It is replaced with
`s-maxage=86400, stale-while-revalidate=604800` in `OG_CACHE_HEADERS`.

It is deliberately **not** `immutable`, and the reason is that the emitted URL is **not** content-hash
keyed as this table used to claim: Next hashes the _route file_, so
`/scholars/hafiz-bilal-ahmed/opengraph-image-4e1rkd` keeps the same suffix when the scholar changes
their headline and changes for every scholar at once when the route file is edited. `immutable` would
therefore pin a teacher's share card to deploy time. If a future Next makes these handlers
prerenderable, take the CDN header off and let the build do it.

Rule of thumb: **`updateTag` for user-visible writes** (read-your-writes — a scholar who edits their bio
must see it immediately), **`revalidateTag(tag, profile)` for tolerant aggregates** (platform stats,
featured lists) where stale-while-revalidate is fine.

Streaming: every list surface has a `<Suspense>` boundary with a **geometry-matched skeleton** so the
layout never shifts (CLS budget 0.02).

## 5. Security architecture

Defence in depth — an attacker must beat all four layers:

1. **Edge** — middleware refreshes the session and enforces route-level role gates.
2. **Action** — `createAction()` runs: auth check → role check → Zod parse → rate limit → Turnstile
   (public forms) → handler → audit write. Never trusts a client-supplied id for ownership.
3. **Database** — RLS + CHECK constraints + the booking transition trigger + `UNIQUE(booking_id)` on
   reviews. Independently sufficient.
4. **Data exposure** — public reads go through `search_scholars()` / views that physically cannot select
   `profiles.phone` or `auth.users.email`.

Additional: `getUser()` (which verifies the JWT with the auth server) is used for anything
authorisation-relevant — **never** `getSession()`, whose cookie payload is client-writable and therefore
untrusted. Service-role key is server-only, never imported into a file lacking `import 'server-only'`.

## 6. Testing strategy

| Layer | Tool                                                                                                | Gate            |
| ----- | --------------------------------------------------------------------------------------------------- | --------------- |
| Types | `tsc --noEmit` + generated DB types diff                                                            | blocks merge    |
| Unit  | Vitest — money/date formatting, state machine, search-param codec, completion score                 | ≥80% on `lib/`  |
| DB    | pgTAP — RLS coverage, illegal transitions rejected, review integrity, **ranking neutrality (TS-4)** | blocks merge    |
| A11y  | axe-core on 8 public routes                                                                         | zero violations |
| E2E   | Playwright — search→enquiry, scholar onboarding, verification approval, review, admin moderation    | blocks deploy   |
| Perf  | Lighthouse CI, mobile throttled, budget: LCP 2.0s / JS 120kB                                        | blocks deploy   |
