# ADR-007 — The ornament is turned up; restraint moves from alpha to zoning

**Status:** accepted (M11) · **Amends:** `docs/06-design-system.md` §1.2, §1.3, §5, §6

## Context

Noor shipped a complete Islamic design vocabulary and almost none of it was visible.

`src/shared/islamic/` has held SVG mihrab, ogee and horseshoe arch masks, muqarnas vaulting, four
tiling motifs, a gold hairline rule, a crescent-and-khatim logomark, an RTL naskh quote component
and Sanad badges since M0. The palette is emerald hue 164 with gold and warm sand in OKLCH, with a
deep-emerald Layl for dark. Fraunces for display, Amiri for Arabic.

All of it was tuned to the edge of perceptibility. `geometric-pattern.tsx` documented
*"keep at or below 0.06 — this is texture, not decoration"*, and every one of the ~20 call sites
shipped between **0.03 and 0.05**, drawn in `currentColor` — the inherited body colour. On `sand-50`
that is nothing. The muqarnas appeared twice on the entire site. Gold was held to one accent per view.

The consequence, stated plainly by the product owner: **a visitor opening the site does not perceive
it as Islamic.** Not "too subtle" — absent. That is a product failure, because the whole proposition
is a trust rail for a Muslim audience, and the audience arrives expecting to recognise it.

Two of the six principles in `docs/06 §1` were the direct cause. Principle 2 ("Geometry, not
decoration… never a clip-art mosque") and principle 3 ("Gold is punctuation") were written against a
real failure mode — the tacky, mosque-silhouette-and-gradient aesthetic that Muslim products fall
into. They defended against the wrong extreme so hard that they landed on the other one.

## Decision

**Raise the ornament, and move the discipline from alpha to zoning.**

The old rule was a single global ceiling on opacity. The new rule is that ornament strength is a
function of what shares the surface:

| Zone | Surface | Alpha |
|---|---|---|
| **1** | Nothing ever sits on it — page-edge bands, divider friezes, muqarnas, the field around an auth card | **14–24%** |
| **2** | Display text ≥30px only — hero, `PageHeader` | **8–10%**, and masked to *zero* under the text |
| **3** | Body copy, form fields, card metadata ≤18px — results grid, filter panel, prose, profile body | **≤4%, unchanged** |

Three mechanisms make it work, and each is load-bearing:

1. **Mask, don't dim.** `<GeometricPattern fade="vignette">` cuts a hole under the copy, so the
   text's computed background is the surface colour and nothing else. A pattern that is *absent* is
   categorically safer than one that is merely faint — and it is the only version an automated check
   could ever agree with, since axe measures an element's own background, never the layer behind it.
2. **Coverage beats alpha.** `scale=140, strokeWidth=1.5` reads far more architectural than
   `scale=80, strokeWidth=1` while covering *less* area. Bigger, thicker, fewer.
3. **Alpha is a token, not a prop.** `--ornament-ink`, `--ornament-ink-quiet`,
   `--ornament-ink-strong`, `--ornament-gold` and `--ornament-gold-line` carry their own alpha, per
   theme. Two ornament layers over each other then composite predictably, which stacked `opacity`
   props do not. Layl needs a different hue *and* a different alpha from light — 16% emerald-700 is
   invisible on emerald-950 — and a token is the only place that can live.

Deliberately **not** named `--color-*`: `tests/unit/contrast.test.ts` pulls every
`--color-…: oklch(…)` declaration in `globals.css` into its AA matrix, and these are decoration that
no text and no state-bearing border ever uses. They reach Tailwind through `@theme inline`, where
the value is a `var()` and equally invisible to that regex.

### Principles 2 and 3, restated

- **Principle 2 stands, and is now met by more of the thing it asks for.** The identity still comes
  from structure — the arch, the rosette, the muqarnas tier, the hairline. What changed is that
  those structures are now at architectural scale instead of at the threshold of vision. A mihrab
  you can see is not a clip-art mosque; it is the principle actually applied.
- **Principle 3 is amended.** Gold is still never a fill. But it is now the *line* — arch outlines,
  card edges, section rules, the header's bottom hairline — via `--ornament-gold-line` at 55%. "One
  gold accent per view" becomes "one gold **surface** per view": the CTA button stays alone.

### The watermark is the brand word, not scripture

`<CalligraphyMark>` renders **نور** — the brand name, "light" — traced from the same Amiri that
`lib/fonts.ts` loads, HarfBuzz-shaped so the contextual forms are real (initial noon, waw, ra).

It is not an āyah, and that is the one place where "bold" and this project's existing values genuinely
collided. **Principle 6 is unchanged and was the deciding constraint**: Qur'anic text appears at
readable size, undistorted, and cited — which is what `<ArabicQuote>` is for. Scripture faded to 8%
behind a search box is not a design choice we are willing to defend, whatever it does for the vibe.

Outlines rather than live text, for a second and unrelated reason: at display size a text watermark
is by far the largest text block on the page and would become the LCP element, and Amiri is
`preload: false` with `display: swap` because it is normally below the fold. An inline `<path>` is
not an LCP candidate at all.

## Consequences

**New primitives** in `src/shared/islamic/`: `EdgeBorder` (the page-margin band), `MihrabFrame`,
`CalligraphyMark`, `GeometricBand`, `CornerOrnament`, `SectionFrame`, plus `arch-paths.ts` and
`geometry.ts` as the single home for the geometry. Three new motifs — `rosette12`, `islimi`,
`strapwork`. `Muqarnas` gains `density`, `tone` and `seam`.

**New motion** in `src/shared/motion/`: `DrawnPaths` (outlines drawing themselves in), `Parallax`,
`SweepRule`, and the `draw` / `sweep` / `bloom` / `spin` variants. Every one has a *structural*
reduced-motion branch — a plain element with no motion wrapper — matching `Reveal`. `Parallax` does
not merely slow down; it never subscribes to scroll.

**What this costs, and the traps it left behind:**

- `MihrabFrame` is not `<Arch>`, and must not become it. `Arch` *masks* its children; used on a hero
  it would clip the search field and any focus ring inside it. `MihrabFrame` draws behind content
  and can clip nothing. Its `preserveAspectRatio` is `"none"` so the stroked outline and the
  `objectBoundingBox` clip of its interior fill stretch identically — letterboxing only the stroke
  left the two tracing different arches. The caller therefore owns the aspect ratio (~5:7).
- **`EdgeBorder` is `xl:` only, and that is load-bearing.** Below 1280px there is no gutter to
  occupy — `Container` is `max-w-7xl` with 20px of padding on a phone — so the band would sit under
  the text or widen the document. `tests/e2e/08-site-health.spec.ts` asserts
  `scrollWidth <= clientWidth + 2` at 412px. **No ornament may use a negative inset.**
- **A gold edge is a `border-color`, not a `box-shadow`.** Two box-shadow utilities on one element
  do not compose: whichever declaration comes later in the sheet wins and the other silently
  disappears. The first attempt at `frame-gold-inset` on the auth card was swallowed whole by
  `shadow-lg`. Hence `@utility edge-gold`, and hence `shadow-gold-lift` being one composite
  declaration rather than a fragment.
- **Ornament inside a card gets its own clipping layer.** Putting `overflow-hidden` on `Card` to
  contain a corner spandrel clips the stretched link's 2px-offset focus outline — a WCAG 2.4.11
  regression that nothing in this repo would catch.
- **The pattern id must encode every geometry-affecting prop.** `fill="url(#id)"` resolves to the
  first match in the document, so two planes differing only in `strokeWidth` silently both render
  the first one's geometry. This was a latent bug the moment `strokeWidth` existed.
- **`tone` on a muqarnas must be a solid colour.** The tier fade already thins each cell; a token
  that is itself low-alpha dims twice and the corbelling flattens into a smear. `density="bold"`
  pairs with `tone="primary"`.
- **Zone 3 is not enforced by anything.** axe cannot see a pattern behind prose, and neither can the
  contrast gate. The results grid, the filter panel and the profile body carry no ornament, and
  keeping it that way is a review responsibility.

**What did not change:** the emerald/gold/sand ramps, every semantic token, the focus ring
(`outline: 2px solid var(--focus-ring)`, emerald-600 / emerald-300), the four inverted assertions in
the contrast gate, and the twelve mirrored literals in `src/lib/color/tokens.ts`. No
`--color-…: oklch(…)` declaration was added, moved or altered, which is why both colour gates passed
untouched throughout.
