# ADR-008 — Premium pass: depth from surfaces, ornament as accent, CSS-first motion

**Status:** accepted (M12) · **Amends:** `docs/06-design-system.md` §4, §5, §6 · **Builds on:** ADR-007

## Context

ADR-007 made the Islamic identity visible, and it worked. Its side effect was that the friezes
carried the whole job of separating one section from the next. The home page had a muqarnas or a
strapwork band between most sections, plus three more stacked in the footer, and every page sat on
one pale ground. Reviewed against production screenshots, the site read as flat (no change of
ground, weak elevation) and busy (the same band again and again) at the same time.

## Decision

1. **Separate sections by surface, not by frieze.** There are now four grounds: the page, `sunken`,
   `tint` (an emerald wash), and `ink`, a deep-emerald band that remaps every semantic token inside
   it (`surface-ink`), so any primitive placed on it is correct with no variant of its own. Interior
   page heroes (`PageHeader`) and the footer are ink by default.
2. **Ornament frequency.** Full-bleed bands (`GeometricBand`, `Muqarnas`) are an accent: **at most one
   per page**, where the page changes register. The ordinary section break is `<OrnamentDivider>` (a
   single khatim on a gold line) or just spacing. `PageHeader` and `SiteFooter` no longer carry a
   muqarnas. The three-zone alpha rules from ADR-007 are unchanged.
3. **Elevation is a six-step composite scale** (`shadow-xs … shadow-2xl`). Each step has three layers
   and is defined per theme (`--elevation-*`), because an ivory-tuned shadow disappears on Layl.
4. **Motion is CSS first.** Hover lift, press, the button sheen, the link underline, the page entrance
   (`<Enter>`) and a scroll reveal (`reveal-on-scroll`, which is scroll-driven) are all CSS, so the
   components that use them stay server components and nothing is left hidden waiting for hydration.
   The client primitives (`Reveal`, `Stagger`, `CountUp`, `SweepRule`, `DrawnPaths`, `Parallax`)
   remain for ordered and once-only choreography.

## Consequences

- `tests/unit/contrast.test.ts` measures every text token inside `surface-ink` against the ink's
  lightest point (`--ink-glow`) in both themes, plus the tint. It caught one failure while this was
  being built: danger text on the ink glow measured 4.42:1, so `surface-ink` uses a lighter
  danger ink.
- Hover lift moves `translate`, never `transform`. The entrance keyframes animate `transform` with
  `fill-mode: both`, and a filled animation value beats any normal declaration, so a card that both
  entered and lifted would never lift.
- `reveal-on-scroll` is not "once". A full-page screenshot taken at scroll 0 shows below-the-fold
  content as blank. Capture with `reducedMotion: 'reduce'`.
- Usage guide for implementers: `docs/ui-premium-guide.md`.
