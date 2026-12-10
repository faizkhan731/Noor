# ADR-009 — One theme: Layl for every page

**Status:** superseded by ADR-012 (2026-12-11) — was accepted 2026-10-16 · **Amends:** `docs/06-design-system.md` §1.4 · **Builds on:** ADR-008

## Context

ADR-008 separated sections by surface, and made interior heroes, CTA bands and the footer `ink`, a
deep-emerald band. On the light theme that put deep-emerald bands between ivory sections on every
page. The product owner reviewed it and found the site showed "two different types of UI": a dark
emerald product in the heroes and a light ivory one in the body.

## Decision

The site presents **one theme, Layl (deep emerald), to every visitor on every route.**

- `ThemeProvider` sets `forcedTheme="dark"`. A `localStorage.theme` left by the old toggle is
  ignored, so no returning visitor sees the ivory palette.
- The theme toggle is removed from the header and the kitchen sink (`theme-toggle.tsx` deleted).
- The browser chrome follows: `viewport.themeColor` and the manifest colours are Layl's background,
  `colorScheme` is `dark`, Turnstile renders its dark widget, and `global-error.tsx` uses Layl's
  literals instead of `prefers-color-scheme`.

## What is kept, deliberately

- **The ivory palette stays in `globals.css`** and stays under `tests/unit/contrast.test.ts`. It
  costs nothing, the contrast gate keeps it honest, and reversing this decision is then a one-line
  change in `theme-provider.tsx` rather than a rebuild of the token file.
- **Transactional email stays light.** Mail clients render it outside the site, and many force a
  light background regardless; `features/email` is unaffected.
- `ink` surfaces still exist. On Layl they are a slightly different emerald, not a different product.

## Consequences

- §1.4's "Light-first" principle is superseded. Layl is still "a deep emerald night, never grey-black,
  never `#000`".
- Audits run in Layl only. Setting `localStorage.theme = 'dark'` before an axe run (AGENTS.md) is now
  a no-op but harmless.
