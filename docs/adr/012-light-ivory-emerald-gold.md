# ADR-012 — One light theme: ivory, emerald, gold

**Status:** accepted (2026-12-11) · **Supersedes:** ADR-009 · **Amends:** `docs/06-design-system.md` §1.4, §2 · **Builds on:** ADR-007, ADR-008

## Context

ADR-009 moved every page to Layl, a deep-emerald night, to end the "two UIs" problem ADR-008 had
created (ivory body, deep-emerald bands). The owner reviewed the Layl site and it was not what they
wanted: they asked for a warm, bright, easy-to-read site — ivory pages, rich emerald as the primary
colour, gold as the ornament — that still looks authentically Islamic. A directory consulted by
parents, congregations and older readers should be easy to use first; the dark site was dramatic but
tiring to read for long, and its low-contrast ornament had to be fought for on every surface.

## Decision

**The site presents one theme, light, to every visitor.**

- `ThemeProvider` sets `forcedTheme="light"`, so a `localStorage.theme = 'dark'` left over from the
  Layl period is ignored. `viewport.themeColor`, `colorScheme`, the manifest colours, the sonner
  toaster, the Turnstile widget and `global-error.tsx` are all light.
- **Palette.** Page `sand-50` (warm ivory, L 0.982) with a fixed `--gradient-room` (a pool of daylight
  at the top, a breath of gold at one corner, parchment at the foot). Cards are `--surface` ivory a
  half-step lighter than the page, with a gold-tinted `--border`, a warm olive-brown shadow and the
  `lacquer` crown; sunken panels and alternating bands are `sand-100` parchment
  (`surface-parchment`). Body ink is `sand-900`, emerald-black, never `#000`; headings read
  `--heading` (`emerald-900`). Primary is `emerald-700` (hover `-800`) with white text; gold is
  hairlines, numerals, badges and the single gold button, which keeps dark ink. Zellige turquoise
  stays a rare secondary. `--input-border` is held to 3:1 so form fields are unmistakable.
- **Ornament** keeps the ADR-007 zones, re-tuned for light: emerald-700 at 9 / 17 / 24% and gold-600
  at 46% (line 70%). Patterns are visible on ivory without ever sitting behind body copy.
- **Ink is punctuation.** `surface-ink` (deep emerald) remains, and works through the same token
  remap, but is reserved for **the footer and at most one CTA panel per page**. Interior page heroes
  use the light wash.
- **Typography.** Body is 16px at 1.65; `type-body` (17/1.75) and `type-lede` for reading copy; the
  display face keeps its weight on ivory.
- **Cards** gain a `notch` prop (`notch-gold`, a keystone tab) beside `corners` and `frame`; the
  hover state is a gold _border colour_ (`edge-gold`), never a stacked box-shadow.
- `/kitchen-sink` shows every primitive on the light theme.

## Avoiding ADR-008's "two UIs"

ADR-008 failed because deep emerald appeared as a band **between** ivory sections on every page and
the two grounds disagreed about everything (type colour, ornament, buttons). Here there is one ground
(ivory) with three tints of it (page, card, parchment) that share all tokens, and a deep-emerald
surface that appears twice at most per page and is the footer. The heading, button and ornament
tokens all remap inside `surface-ink`, so even there nothing needs a variant. A reviewer should
reject any page with deep-emerald bands in the body beyond the single CTA panel.

## What is kept

- The `.dark` block stays in `globals.css`, unreferenced and still under the contrast gate, as does
  the `BROWSER_THEME_COLOR.dark` / `*Dark` token set (the Open Graph cards are still drawn in Layl).
  Restoring a dark theme is a `ThemeProvider` change.
- Transactional email was always light and is unaffected.

## Consequences

- `tests/unit/contrast.test.ts` now gates the light theme as primary: it reads the real `:root`
  block and crosses every text token with every ground (page, card, raised, lacquer, parchment, tint)
  at 4.5:1, plus the input border and focus ring at 3:1. No threshold was lowered: `gold-700` was
  darkened (L 0.545 → 0.525) because the ivory page is slightly darker than the old page.
- The `dark:` Tailwind variant is inert; new code must not rely on it.
- Open Graph share cards remain Layl-coloured until someone chooses to redraw them.
- Audits (axe) run on the light theme only.
