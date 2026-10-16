# ADR-001 — Adapting the plan to Next.js 16

**Status** Accepted · **Date** 2026-07-26 · **Supersedes** parts of `05-architecture.md`,
`08-api-design.md`, `09-auth-flow.md`

## Context

The planning suite was written against Next.js 15. `create-next-app` installs **Next 16.2.12**, and the
user confirmed we build on 16. Next 16 changes several conventions the plan depended on. Verified against
the bundled docs in `node_modules/next/dist/docs`, not from memory.

## Deltas that affect us

| #   | Next 15 (as planned)                                   | Next 16 (actual)                                                                                           | Impact                                                                                                       |
| --- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 1   | `src/middleware.ts`, `export function middleware()`    | **`src/proxy.ts`, `export function proxy()`**. Runtime is **Node only** — edge is not supported in `proxy` | Rename. Node runtime is a _benefit_: the Supabase SSR client and our Postgres rate limiter both prefer Node. |
| 2   | `revalidateTag('tag')`                                 | `revalidateTag('tag', cacheLifeProfile)` — second arg **required**; single-arg form is a type error        | Every revalidation call site                                                                                 |
| 3   | —                                                      | **`updateTag('tag')`** — Server-Action-only, read-your-writes: expires _and_ refreshes in the same request | This is what our mutations actually want. Stale-while-revalidate is wrong for "I just edited my profile".    |
| 4   | `unstable_cache(fn, keys, { tags })`                   | **`'use cache'` directive** + `cacheLife()` / `cacheTag()`, now stable (no `unstable_` prefix)             | All query functions                                                                                          |
| 5   | `experimental.ppr` + `export const experimental_ppr`   | **`cacheComponents: true`** — PPR is the default behaviour under it                                        | Config-level opt-in                                                                                          |
| 6   | `export const revalidate = 3600`                       | Replaced by `cacheLife()` inside `use cache`                                                               | Route segment configs                                                                                        |
| 7   | `next lint`                                            | Removed. ESLint CLI directly; `next build` no longer lints                                                 | CI must run `eslint` as its own step                                                                         |
| 8   | Sync `params`/`searchParams` tolerated                 | Fully async, enforced. `next typegen` emits `PageProps<'/route'>` helpers                                  | Already assumed async; adopt the typed helpers                                                               |
| 9   | `opengraph-image` got sync `params`                    | `params` and `id` are **Promises**                                                                         | Our per-scholar OG route                                                                                     |
| 10  | `images.qualities` unrestricted, `minimumCacheTTL` 60s | Defaults `[75]` and 4h                                                                                     | Set explicitly in config                                                                                     |

## Decision

**Enable `cacheComponents: true`.**

This is not merely "the new way" — it is a better fit for Noor than the ISR model we planned:

- Our public pages are _mostly_ static with a few personal islands (the header's user menu, a bookmark
  state, "you already enquired"). Under Cache Components those pages ship a **static shell instantly**
  and stream only the personal parts. That is exactly the LCP ≤2.0s budget in PRD §7, achieved
  structurally rather than by optimisation effort.
- It **forces** the discipline we wrote into the design system anyway: any uncached async access must sit
  inside `<Suspense>` with a real fallback. Our skeletons are already specified to match component
  geometry 1:1, so the constraint costs us nothing and the build now _fails_ if someone forgets a
  boundary.
- `updateTag` gives read-your-writes for free on mutations, which is the correct semantic for a profile
  editor and removes a class of "I saved but it still shows the old value" bugs.

**Cost, stated honestly:** cookie-reading components (anything auth-aware) cannot be prerendered and must
be wrapped in `<Suspense>`. This is more upfront care per route. Accepted — it is the same care the
design system already demanded.

## Consequences

- `src/proxy.ts` replaces `src/middleware.ts` throughout. Auth flow doc §7 is renamed accordingly; the
  three-layer defence model is unchanged.
- Query functions in `features/*/queries.ts` use `'use cache'` + `cacheTag('scholar:'+id)` +
  `cacheLife(...)` instead of `unstable_cache`.
- Mutations use `updateTag(...)` (immediate) rather than `revalidateTag(...)` (stale-while-revalidate),
  except for genuinely tolerant caches like platform-wide stats, which use
  `revalidateTag('stats', 'hours')`.
- CI runs `eslint` as a discrete step since `next build` no longer lints.
- `next typegen` runs before typecheck so `PageProps<'/scholars/[slug]'>` helpers exist.

## Not adopted

- **React Compiler** (`reactCompiler: true`) — stable in 16, but it relies on Babel and measurably slows
  builds. Our components are not re-render-bound; we will revisit with profiling data in M7 rather than
  paying the build cost for all of M0–M6.
- **`use cache: remote`** — deferred until we see real serverless cache-miss rates in staging.
- **`unstable_instant`** — revisit during the M7 performance pass.
