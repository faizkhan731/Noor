<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

<!-- END:nextjs-agent-rules -->

# Noor — project conventions

**Read `docs/README.md` first.** The planning suite is the source of truth; code that contradicts it is a
bug in one or the other. `docs/adr/` records decisions that supersede the original plan.

## Next 16 specifics (see `docs/adr/001-next-16-adaptation.md`)

- `src/proxy.ts`, `export function proxy()` — **not** `middleware`. Node runtime only.
- `cacheComponents: true` is on. Any uncached async access must sit inside `<Suspense>` or a
  `'use cache'` function, or the build fails. This is intentional.
- `updateTag(tag)` for user-visible writes (read-your-writes); `revalidateTag(tag, profile)` — two
  arguments, always — for tolerant aggregates. `unstable_cache` is gone.
- `params` / `searchParams` are Promises everywhere, including `opengraph-image` and `sitemap`.
- `next build` does not lint. Run `pnpm lint` separately.
- **A `<Suspense>` boundary must wrap something genuinely uncacheable, and its fallback must
  occupy space.** Wrapping a fully-cached section punches a dynamic hole for no benefit, and
  `fallback={null}` makes a boundary that fails to resolve completely invisible — no skeleton,
  no gap, no error. Two home-page sections shipped missing this way (see roadmap M7).
- **A rebuild does not invalidate `'use cache'`.** The entries persist in `.next/cache` and are
  reused by the next build, so a schema or seed change can appear to have no effect: the page
  serves the pre-change value with a clean `pnpm build` and no error. `rm -rf .next` before
  concluding that new data "isn't reaching the page" — this cost a debugging pass on the
  marital-status field, where the DB, PostgREST and the mapping were all correct.
- **Client chunking follows the module graph, not what renders.** A server component that
  returns `null` still contributes its statically-imported client components to the bundle,
  and Turbopack will co-locate them with whatever else is in that chunk. `dynamic()` at the
  render site does not undo it — move the `import()` inside the component that needs it.

## Verifying UI in a browser

- **Presence is not interactivity.** A production build can render a Suspense boundary's content and
  leave it inert — the controls are visible, accept input, and do nothing. Check for a
  `__reactFiber$` key on a node inside the boundary, or better, drive the control and assert the
  effect. Verify it in a painted viewport, not a background tab — see the visibility entry below.
- **`curl | grep` is not verification.** A string in the HTML proves nothing about what a visitor
  sees — stranded content sits in a `div[hidden]` and greps clean. `/scholars` was reported as
  "rendering results" for an entire investigation on the strength of `curl … | grep '8 scholars'`.
  Load the page and count visible nodes.
- **Assert visibility with `offsetParent`, never with text.** `innerText` on a `display:none`
  element falls back to `textContent`, so text-based checks pass for content nobody can see.
  This is exactly how two missing sections went unnoticed for four milestones.
- **Check `document.visibilityState` before trusting any timing-dependent browser measurement.**
  A tool-driven Chrome tab is often `hidden`, and `requestAnimationFrame` does not fire in a tab
  the browser is not painting. React schedules its batched Suspense reveal on rAF, so in such a
  tab content legitimately stays in the hidden `<div id="S:n" hidden>` staging container with the
  fallback still on screen — no console error, nothing wrong. This was misdiagnosed as a Next.js
  defect across an entire investigation (ADR-003, withdrawn). Confirm anything that looks like a
  framework bug in a painted viewport — Playwright, headless or headed, reports `visible` and
  fires rAF — before believing it, and _especially_ before believing a minimal reproduction,
  which otherwise just reproduces your instrument.
- **A fix that must run without React cannot use `useEffect`** — React does not flush passive
  effects for a root whose hydration has not completed, so an effect cannot repair a condition
  that blocks hydration.
- **Suspense boundary state is readable from the DOM** when you do need to inspect it: `$RB.length`
  is the pending reveal queue, and the boundary comment markers are `$` resolved, `$?` pending,
  `$~` postponed.
- Accessibility is audited with axe-core (a devDependency). **It must be served same-origin**: the
  CSP added in M8 has `script-src 'self'`, which blocks the cross-origin injection the audit used
  before (ADR-002). Copy `node_modules/axe-core/axe.min.js` to `public/__axe.js` — already in the
  eslint ignore list — restart the server so the asset is picked up, inject `/__axe.js`, run the
  `wcag2a,wcag2aa,wcag21a,wcag21aa,best-practice` tag sets, then delete the file. Public routes are
  at zero violations on the light theme (the only one presented, ADR-012); keep them there.
- **Never audit a page whose stylesheet did not load.** axe reports browser defaults as real
  failures — an unstyled run produced _214 phantom contrast violations_. Assert
  `getComputedStyle(document.documentElement).getPropertyValue('--muted-foreground') !== ''`
  before believing any result.
- **Running the Playwright suite rebuilds `.next` and breaks a separately-running `pnpm start`.**
  `webServer` does `pnpm build && pnpm start`, so chunk hashes change under your server and every
  asset 404s while the pages still render — unstyled, no error. Start your own server _after_
  Playwright finishes, not before. (Also: `kill` needs a moment; a `pnpm start` racing the old
  process dies with `EADDRINUSE` and leaves the stale server holding the port.)
- **Opacity defeats a contrast token.** `opacity-60` on `text-muted-foreground` shipped at 2.43:1
  even though the token is held to 4.5:1 — a contrast guarantee is only worth what compositing
  leaves of it. Dim by choosing a colour, not by fading one.
- **One axe run per page load.** axe caches its style snapshot, so a second `axe.run()` after
  toggling `.dark` reports the _previous_ theme's colours against the new theme's backgrounds —
  31 phantom contrast failures, measured. The site is light-only (ADR-012), so a single
  reload and one axe run per page is the whole procedure.
- **`--muted-foreground` is held to 4.5:1, not 3:1.** It labels form hints and metadata at
  `text-xs`, which is normal-size text. It was sand-500 (3.4:1) with a large-text allowance
  baked into `tests/unit/contrast.test.ts`; both were wrong. Text on `--accent-subtle` uses
  `--accent-on-subtle`, not `--accent-text` — gold-700 is AA on the page but 4.43:1 on gold-100.

## Non-negotiables

1. **The database is the security boundary.** RLS + constraints must reject anything the action layer
   would reject. Server actions are UX, not security.
2. **`supabase.auth.getUser()`, never `getSession()`** for anything authorisation-relevant.
3. **Server Components by default.** `'use client'` needs a reason and belongs at the leaves.
4. **Features never import from other features.** Promote shared code to `src/shared/`.
5. **Components take view-models, not raw DB rows.**
6. **Maslak and madhhab are filters, never inputs to ranking** (PRD TS-4).
7. **Contact details are gated until a booking is accepted** (PRD TS-1).
8. **Logical CSS properties only** (`ps-*`/`pe-*`, `start`/`end`) so RTL is free later.

## Design system

- Components consume the **semantic** tokens (`bg-surface`, `text-muted-foreground`, `bg-primary`),
  never a raw ramp (`bg-emerald-600`) — except where a comment explains why.
- **Ornament strength follows the three-zone rule** (ADR-007). Zone 1 — surfaces nothing sits on
  (edge bands, friezes, muqarnas, the field around an auth card) — runs at 14–24%. Zone 2 — a plane
  carrying display text ≥30px — runs at 8–10% **and** masks itself to zero under the text with
  `fade="vignette"`. Zone 3 — body copy, form fields, card metadata — gets **no** ornament. Alpha
  comes from an `--ornament-*` token, never from an `opacity` prop, so stacked layers composite
  predictably. Nothing enforces Zone 3: axe measures an element's own background, not the layer
  behind it, so this is a review responsibility.
- **No ornament may use a negative inset, and `EdgeBorder` is `xl:` only.** Below 1280px there is no
  gutter — `Container` is `max-w-7xl` with 20px of padding on a phone — and
  `08-site-health.spec.ts` asserts `scrollWidth <= clientWidth + 2` at 412px.
- **A gold edge is `edge-gold` (a `border-color`), never a `box-shadow`.** Two box-shadow utilities
  on one element do not compose: the later declaration wins and the other silently disappears. This
  is also why `shadow-gold-lift` is one composite declaration rather than a fragment.
- **`MihrabFrame` draws; `Arch` masks.** `Arch` clips its children, so it must never wrap a hero —
  it would cut off the search field and any focus ring inside it. `MihrabFrame` renders behind
  content and clips nothing; its `preserveAspectRatio` is `none`, so the caller owns the ~5:7 box.
- **Contain a card's ornament in its own layer.** `overflow-hidden` on the `Card` itself clips the
  stretched link's 2px-offset focus outline — a WCAG 2.4.11 regression no test here catches.
- Type uses composite utilities: `type-display-xl`, `type-h1`, `type-h2`, `type-h3`, `type-overline`,
  `type-arabic`. Never a bare size utility for display text — it loses the serif.
- Arches are **SVG masks** (`arch-pointed` / `arch-ogee` / `arch-horseshoe`), not `border-radius`.
  A mask clips `border` and `box-shadow`; design around that.
- Gold is punctuation. `gold-700` is the lightest gold usable as text on ivory; `gold-300` on deep-emerald ink.
  Gold **buttons use dark ink** — white on gold fails AA.
- **Never `aria-label` a `<div>` or `<span>`.** Neither has a role that supports an accessible
  name, so the label is silently discarded — and if the visible content is `aria-hidden`, the
  element announces as nothing. Use real text in a `sr-only` span. This shipped three times
  (stats, testimonial ratings, review ratings); ratings now go through `StarRating`.
- Focus rings read `var(--focus-ring)`, which is theme-aware and measured against every surface
  it lands on in `tests/unit/contrast.test.ts`. WCAG 2.4.11 wants 3:1 for the indicator itself.
- All motion goes through `src/shared/motion/` so `prefers-reduced-motion` is honoured by construction.
- `/kitchen-sink` renders every primitive on the light theme (ADR-012). Update it when you add one.

## Database

- Migrations are generated from `docs/04-data-model.md`. Change the doc and the migration together.
- **`cardinality()`, not `array_length()`, in a CHECK constraint.** `array_length('{}', 1)` is NULL,
  and NULL in a CHECK reads as _satisfied_ — an empty array sails through. A CHECK may not contain a
  subquery either, so anything needing `unnest` belongs in an immutable helper function.
- **A new table needs BOTH an RLS policy and a `GRANT`.** Policies alone yield `permission denied`;
  grants alone yield a data leak. `supabase/tests/rls_coverage.test.sql` fails the build on either.
- Grants are least-privilege per table. There is no `ALTER DEFAULT PRIVILEGES`, deliberately.
- Public reads go through `search_scholars()` / `scholar_public_profile()`, whose return types cannot
  contain phone or email. Do not add a table-level public read path around them.
- **`profiles` is self-read _plus staff_, and gains no third path.** The one SELECT policy is
  `id = (select auth.uid()) or public.is_staff()` (0006) — so moderators and admins read every
  column of every row, including `phone` and `date_of_birth`, and the verification queue and admin
  user list depend on that. Do not "fix" it to self-only; do not describe it as self-only either,
  which this file did until it was measured.
  What must never be added is a **relationship-scoped** read policy. The row carries `phone`,
  `date_of_birth` and `address_line`, so "anyone I share a booking with" hands a scholar the
  seeker's phone the moment an enquiry lands, before acceptance (PRD TS-1). When a party needs
  something about the other party, add a `security definer` function whose **return type cannot
  express** the sensitive column, as `booking_counterparty_names()` does (0029). A policy you
  widened is a leak; a column you never returned cannot become one.
  The "cannot express" rule covers phone, email, date of birth and address — **not** `gender` or
  `marital_status`, which `scholar_public_profile()` publishes to `anon` on purpose (0030).
- `publicDb` (`lib/supabase/public.ts`) for cacheable public reads — `use cache` cannot read cookies.
  `createClient()` (`lib/supabase/server.ts`) for anything per-user, inside `<Suspense>`.
  `createAdminClient()` bypasses RLS; use it only where a user must not be the actor.

## Security

- **There is no CSP nonce, deliberately** (ADR-002). Nonces require dynamic rendering, which would
  undo Cache Components on every route. `script-src` therefore carries `'unsafe-inline'`, and the
  compensating control is that the app has **no HTML injection path**: the only
  `dangerouslySetInnerHTML` is JSON-LD escaped by `jsonLdScript()`, tested in
  `tests/unit/json-ld.test.ts`. Keep it that way — a new `dangerouslySetInnerHTML` is a security
  change, not a rendering one.
- The policy is applied in `proxy.ts`, not `next.config.ts`, so it also covers the redirects and the
  `/403` rewrite the proxy produces itself.
- **The environment is checked at boot** (`src/instrumentation.ts`). A production build refuses to
  start on a bad config rather than failing at first use. `NOOR_ALLOW_INSECURE_ENV=1` is the escape
  hatch for running `pnpm start` locally, and must never be set in a deployed environment.

## Query performance

- **A `security definer` SQL function is never inlined, so it is planned once with its arguments as
  placeholders.** With many `($n is null or col = $n)` predicates the planner multiplies their
  selectivities, estimates ~1 row, and picks nested loops over the whole table. `search_scholars()`
  measured **13.7 s generic vs 30 ms custom** on identical data — the same body, only a different
  plan. The fix was `language plpgsql`, whose plan cache keeps using custom plans while they cost
  less (migration 0022). Suspect this before reaching for an index: no index helps a misestimate.
- **Do not trust a `Function Scan` line in EXPLAIN.** It hides the whole plan. Reproduce the body as
  a `prepare`/`execute` pair to see it, and `set plan_cache_mode = force_generic_plan` to reproduce
  what the function actually gets.
- **Page before you expand.** `count(*) over ()` forces the full matching set to materialise, so any
  correlated subquery in the SELECT list runs for every match rather than for the rows returned.
  Rank and LIMIT on cheap columns first, attach per-row arrays after (migration 0021).

```bash
pnpm db:start    # local stack (needs Docker)
pnpm db:reset    # re-apply migrations + seed
pnpm db:types    # regenerate src/types/database.ts — commit the diff
pnpm exec supabase test db   # pgTAP: RLS coverage, grants, ranking neutrality, integrity, auth hook
```

**`db:reset` does NOT reload `config.toml`.** It restarts containers but keeps their
configuration, so an auth change (hooks, OTP expiry, redirect URLs) appears to do nothing.
Run `supabase stop && supabase start` after editing config.

## Auth

- **Three layers, and only one is the boundary.** `proxy.ts` is a convenience gate,
  `requireUser`/`requireRole` guard the page, RLS protects the data. Never rely on the first two.
- **Roles come from the JWT claim** stamped by `custom_access_token_hook`. The hook runs as
  `supabase_auth_admin` and is _not_ SECURITY DEFINER, so it needs an explicit RLS read policy on
  `user_roles` (migration 0012). Without it every user is silently stamped `seeker` — no error,
  just the wrong answer. `supabase/tests/auth_hook.test.sql` guards this.
- **`readRoleClaim` reads `app_metadata` only.** `user_metadata` is user-writable; a role read from
  there would be self-assignable.
- **Pure auth logic lives in `lib/auth/roles.ts`** (no `server-only`) so it stays unit-testable.
  `session.ts` does the I/O.
- **Every mutation goes through `createAction()`.** Order: rate limit → auth → role → Turnstile →
  Zod → handler → audit. Never take an owner id from action input.
- **Rate limiting fails closed** and Turnstile fails closed in production when unconfigured.
- **Seeding `auth.users` requires empty-string token columns** (`confirmation_token`, etc.).
  NULL makes GoTrue's scanner fail and the account can never sign in.

## Verification

```bash
pnpm verify      # typegen + tsc + eslint + vitest
pnpm build       # must stay clean; Cache Components surfaces missing Suspense boundaries
pnpm test        # includes the OKLCH→sRGB WCAG contrast gate on the real token file
```

The contrast test has already caught two shipped defects. Do not weaken it to make a colour pass —
change the colour.
