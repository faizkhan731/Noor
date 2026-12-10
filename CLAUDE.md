# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

`AGENTS.md` (imported above) carries the conventions and the hard-won gotchas — read it as binding.
This file covers only commands and orientation. `docs/` is the source of truth for behaviour;
`docs/adr/` supersedes it where they disagree.

## Commands

```bash
pnpm dev                     # next dev
pnpm build && pnpm start     # production build; the only way Cache Components behaves for real
pnpm verify                  # typecheck (typegen + tsc) + eslint + vitest — the gate before any hand-off
pnpm format                  # prettier --write (with the tailwind class-order plugin)
```

Individual tests:

```bash
pnpm exec vitest run tests/unit/contrast.test.ts      # one unit file
pnpm exec vitest run -t 'focus ring'                  # one test/describe by name
pnpm exec vitest                                      # watch mode

pnpm exec playwright test tests/e2e/05-auth-and-access.spec.ts
pnpm exec playwright test --ui                        # headed, time-travel debugging
pnpm exec supabase test db supabase/tests/rls_coverage.test.sql   # one pgTAP file
```

Database lifecycle (Docker required) is in `AGENTS.md § Database`; `pnpm db:qa` additionally loads
`supabase/seed_qa.sql` over a fresh reset for hand-testing dashboards.

## Testing layers, and what each one is for

- **`tests/unit/`** (vitest, node env) — pure logic and the shipped-defect gates: the OKLCH→sRGB
  contrast gate against the real token file, CSP shape, JSON-LD escaping, env validation, auth
  redirect/role logic. Coverage thresholds (80% lines/functions) apply to `src/lib/**` only.
- **`supabase/tests/*.test.sql`** (pgTAP) — the security boundary itself: RLS coverage, per-table
  grants, ranking neutrality (PRD TS-4), the auth hook, trust-rail invariants. A new table fails
  `rls_coverage.test.sql` until it has both a policy and a grant.
- **`tests/e2e/`** (Playwright, port 3100, `fullyParallel: false`) — runs against `pnpm build &&
pnpm start`, never `next dev`, because two home-page sections once existed in dev and not in
  production. `auth.setup.ts` signs in once per role; specs reuse the storage state and share
  seeded rows, hence the single worker.

## Architecture orientation

Imports flow one way only — `app/` → `features/` → `shared/` → `lib/` → `types/`, and a feature never
imports from a sibling feature. This **is** enforced in lint now (`eslint.config.mjs`:
`import/no-restricted-paths` plus `no-restricted-imports`). The 13 pre-existing violations across 10
files are enumerated in `KNOWN_BOUNDARY_DEBT` in that file, each with its offending import and
remedy — new code must not add to the list.

- **`src/app/`** — route groups mirror audiences: `(marketing)`, `(discovery)` (`/scholars`,
  `/scholars/[slug]`, and the `/[country]/[state]` SEO tree), `(auth)`, `(onboarding)`,
  `(dashboard)`, `(admin)`. `src/app/api/` is only webhooks, OAuth callback, health and cron —
  never app mutations. `/kitchen-sink` renders every primitive on the light theme.
- **`src/features/<slice>/`** — `{actions,queries,schemas,types,components}`. A slice may reach into
  `shared/` and `lib/`, never into a sibling slice.
- **Two demand rails, deliberately separate tables** (ADR-004): `features/booking` (a seeker
  enquires against a specific scholar; contact details gated until acceptance) and
  `features/requests` (a seeker posts a need, scholars apply). Folding them together would have
  made every trust-rail invariant conditional.
- **Mutations**: one entry point, `createAction()` in `src/lib/actions/create-action.ts` —
  rate limit → auth → role → Turnstile → Zod → handler → audit, in that order, cheapest check
  first. `ctx.userId` comes from a verified JWT; a handler never takes an owner id from input.
- **Reads**: public/cacheable through `search_scholars()` / `scholar_public_profile()` via
  `publicDb`; per-user through `createClient()` inside `<Suspense>`; `createAdminClient()` only
  where the user must not be the actor.
- **State lives in the URL** for all public discovery (`features/search/search-params.ts`,
  `features/requests/board-params.ts`) — shareable, cacheable, crawlable, and no client-side
  data-fetching library on the search path.
- **Cross-cutting**: `src/proxy.ts` (CSP + convenience gate), `src/instrumentation.ts` (boot-time
  env check), `src/config/{env,nav,site}.ts`, `src/types/database.ts` (generated — regenerate with
  `pnpm db:types` and commit the diff).
