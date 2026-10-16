import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

/**
 * The layering rule, enforced.
 *
 * `docs/05-architecture.md` §1 has said "Enforced by an ESLint boundary rule, not by
 * convention" since M0, and there was no such rule — so the one sentence in the
 * planning suite that promised the architecture could not rot was itself the rot.
 * Two violations were introduced and caught by hand in a single session
 * (`shared/layout/dashboard-counts.ts` reaching into `features/moderation`, and
 * `features/marketing` reaching into `features/auth` for the Turnstile widget),
 * which is the rate you would expect from a convention nothing checks.
 *
 *     app/         routing, layouts, metadata, streaming boundaries
 *       └── features/    vertical slices; a slice never imports a sibling
 *             └── shared/    cross-feature UI, hooks, primitives
 *                   └── lib/    framework-agnostic: supabase, auth, validation
 *                         └── types/   generated DB types + domain types
 *
 * Two rules, because they catch different things and neither is sufficient:
 *
 *   - `no-restricted-imports` matches the **specifier string**, so it covers the
 *     `@/…` alias form — which is what every cross-directory import in this
 *     codebase uses — and it works with no resolver configuration at all.
 *   - `import/no-restricted-paths` matches the **resolved file**, so it also covers
 *     `../../other-feature/actions`, which no string pattern can distinguish from a
 *     legitimate `../../actions` within the same slice.
 *
 * The slice list is read from the filesystem rather than typed out. A hardcoded list
 * silently stops covering the next slice somebody adds, which is the same class of
 * failure as having no rule.
 */
const SRC = new URL('./src/', import.meta.url);

const FEATURES = readdirSync(new URL('features/', SRC), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

const SIBLING_MESSAGE =
  'A feature may not import from another feature. Promote the shared code to src/shared/ ' +
  '(or pass it in from the app/ layer as a slot). See docs/05-architecture.md §1.';

const DOWNWARD_ONLY = (layer, allowed) =>
  `Imports flow one way only: app/ → features/ → shared/ → lib/ → types/. ` +
  `${layer} may only import from ${allowed}. See docs/05-architecture.md §1.`;

/** `no-restricted-imports`, keyed on the `@/` alias form. */
function aliasBoundaries() {
  const glob = (root) => [`@/${root}`, `@/${root}/*`, `@/${root}/**`];

  return [
    {
      files: ['src/shared/**/*.{ts,tsx}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: [...glob('features'), ...glob('app')],
                message: DOWNWARD_ONLY('shared/', 'lib/ and types/'),
              },
            ],
          },
        ],
      },
    },
    {
      files: ['src/lib/**/*.{ts,tsx}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: [...glob('features'), ...glob('shared'), ...glob('app')],
                message: DOWNWARD_ONLY('lib/', 'types/ and other lib/ modules'),
              },
            ],
          },
        ],
      },
    },
    {
      files: ['src/types/**/*.{ts,tsx}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: [...glob('features'), ...glob('shared'), ...glob('lib'), ...glob('app')],
                message: DOWNWARD_ONLY('types/', 'nothing — it is the bottom of the stack'),
              },
            ],
          },
        ],
      },
    },
    // One block per slice: everything under @/features except its own directory.
    // Negations must follow the positive patterns — `group` is order-sensitive.
    ...FEATURES.map((name) => ({
      files: [`src/features/${name}/**/*.{ts,tsx}`],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: [
                  '@/features/*',
                  '@/features/*/**',
                  `!@/features/${name}`,
                  `!@/features/${name}/**`,
                ],
                message: SIBLING_MESSAGE,
              },
              {
                group: ['@/app', '@/app/*', '@/app/**'],
                message: DOWNWARD_ONLY('features/', 'shared/, lib/ and types/'),
              },
            ],
          },
        ],
      },
    })),
  ];
}

/**
 * `import/no-restricted-paths`, keyed on the resolved file.
 *
 * `except` entries are relative to `from`. `basePath` has to be absolute for the
 * zones to resolve the same way regardless of where eslint is invoked from.
 */
function resolvedPathBoundaries() {
  return {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'import/no-restricted-paths': [
        'error',
        {
          basePath: fileURLToPath(new URL('.', import.meta.url)),
          zones: [
            { target: './src/shared', from: './src/features', message: SIBLING_MESSAGE },
            {
              target: './src/shared',
              from: './src/app',
              message: DOWNWARD_ONLY('shared/', 'lib/ and types/'),
            },
            {
              target: './src/lib',
              from: './src/features',
              message: DOWNWARD_ONLY('lib/', 'types/ and other lib/ modules'),
            },
            {
              target: './src/lib',
              from: './src/shared',
              message: DOWNWARD_ONLY('lib/', 'types/ and other lib/ modules'),
            },
            {
              target: './src/lib',
              from: './src/app',
              message: DOWNWARD_ONLY('lib/', 'types/ and other lib/ modules'),
            },
            ...FEATURES.map((name) => ({
              target: `./src/features/${name}`,
              from: './src/features',
              except: [`./${name}`],
              message: SIBLING_MESSAGE,
            })),
          ],
        },
      ],
    },
  };
}

/**
 * Every violation that existed when the rule was switched on — a register, not a
 * silence.
 *
 * The rule was added in the same pass that found these, and restructuring ten files
 * to satisfy a lint rule in the pass that introduces it is how a boundary change
 * turns into an unreviewable diff. So the gate is `error` for everything else and
 * these are listed explicitly: each entry names the offending import and what it
 * would take to remove it, and the list can only grow by somebody editing this file
 * on purpose.
 *
 * Two shapes, and they want opposite remedies:
 *
 *   - **`shared/` importing `features/`** is an inversion. `public-shell` and
 *     `dashboard-shell` are composition roots that ended up a layer too low; the fix
 *     is for them to take the account menu and the bell as *slots* from `app/`,
 *     which is the pattern `ReviewsSection`/`MessageThread` already use for the
 *     report control. `site-footer` is simpler — `HijriDate` is not a feature at
 *     all and belongs in `shared/islamic/`, which already exists.
 *   - **`features/{marketing,search}` importing `features/scholars`** is a missing
 *     promotion. `ScholarCard`, the scholar view-model type and the bookmark helper
 *     are consumed by three slices, which by definition makes them shared.
 */
const KNOWN_BOUNDARY_DEBT = [
  {
    file: 'src/shared/layout/public-shell.tsx',
    imports: [
      '@/features/auth/components/header-account',
      '@/features/notifications/header-notifications',
    ],
    remedy: 'accept both as slots from the app/ layer',
  },
  {
    file: 'src/shared/layout/dashboard-shell.tsx',
    imports: [
      '@/features/auth/components/header-account',
      '@/features/notifications/header-notifications',
    ],
    remedy: 'accept both as slots from the app/ layer',
  },
  {
    file: 'src/shared/layout/site-footer.tsx',
    imports: ['@/features/islamic/hijri-date'],
    remedy: 'move HijriDate to src/shared/islamic/, where its siblings already live',
  },
  {
    file: 'src/features/marketing/components/featured-scholars.tsx',
    imports: ['@/features/scholars/components/scholar-card', '@/features/scholars/queries'],
    remedy: 'promote ScholarCard to shared/; pass the scholars in from the page',
  },
  {
    file: 'src/features/marketing/components/popular-cities.tsx',
    imports: ['@/features/scholars/queries'],
    remedy: 'pass the cities in from the page',
  },
  {
    file: 'src/features/marketing/components/testimonials.tsx',
    imports: ['@/features/scholars/queries'],
    remedy: 'pass the testimonials in from the page',
  },
  {
    file: 'src/features/marketing/components/trust-strip.tsx',
    imports: ['@/features/scholars/queries'],
    remedy: 'pass the counts in from the page',
  },
  {
    file: 'src/features/search/components/search-results.tsx',
    imports: ['@/features/scholars/bookmarks', '@/features/scholars/components/scholar-card'],
    remedy: 'promote ScholarCard and the bookmark helper to shared/',
  },
  {
    file: 'src/features/search/queries.ts',
    imports: ['@/features/scholars/types'],
    remedy: 'promote the scholar view-model type to shared/ or types/',
  },
  {
    file: 'src/features/scholars/profile-queries.ts',
    imports: ['@/features/search/queries (dynamic import)'],
    remedy: 'move the shared read into a module both slices may import',
  },
];

const boundaryDebtOverrides = () =>
  KNOWN_BOUNDARY_DEBT.map((entry) => ({
    name: `boundary-debt:${entry.file}`,
    files: [entry.file],
    rules: {
      'no-restricted-imports': 'off',
      'import/no-restricted-paths': 'off',
    },
  }));

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    // Vendored axe-core, copied into public/ only while an accessibility audit
    // is running. It has to be same-origin: the CSP added in M8 blocks the
    // cross-origin injection the audit used to rely on (docs/adr/002).
    'public/__axe.js',
    'tests/e2e/.auth/**',
    'playwright-report/**',
    'test-results/**',
  ]),
  ...aliasBoundaries(),
  resolvedPathBoundaries(),
  // Last, so it wins over the boundary blocks above.
  ...boundaryDebtOverrides(),
]);

export default eslintConfig;
