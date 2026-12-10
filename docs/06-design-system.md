# Noor — Design System & Wireframes

## 1. Design principles

1. **Calm authority.** This product is consulted, not browsed. Generous whitespace, slow easing, no
   urgency patterns, no countdown timers, no red badges on anything that isn't genuinely urgent.
2. **Geometry, not decoration — at architectural scale.** Islamic identity comes from _structure_ —
   the pointed arch, the 8- and 12-fold rosette, the muqarnas tier, the strapwork band, the hairline
   rule — used as layout primitives. Never a clip-art mosque. But structure has to be **visible**:
   this principle was first applied at 3–5% opacity, and the result was a site that read as generic
   (ADR-007). Ornament now runs to 24% where nothing sits on it. Restraint lives in the zoning
   below, not in a global alpha ceiling.
3. **Gold is the line, never the fill.** Gold appears on verified badges, hairline rules, arch
   outlines, card edges, and one gold **surface** per view. The instant gold becomes a fill colour,
   the product looks cheap — `gold-500` on ivory is 2.4:1 and banned for text by a test, not by a
   convention.
4. **One light theme: ivory, emerald, gold** (ADR-012, reversing ADR-009's Layl-only). Every page is
   warm ivory parchment with layered depth (page → ivory card → parchment band), deep emerald for
   primary actions and headings, gold for hairlines, numerals, badges and key highlights, and body ink
   that is emerald-black, never `#000`. Deep-emerald `ink` appears **only** as the footer and at most
   one CTA panel per page — it is a punctuation mark inside one product, not a second UI (ADR-008's
   "two UIs" warning). Layl stays in the token file as a retired `.dark` block, unreferenced and still
   under the contrast gate.
5. **Motion carries meaning.** Enter = rise + fade (content arriving). Exit = fade only. Emphasis = scale
   ≤1.02. If an animation doesn't clarify a relationship, it's deleted.
6. **Respect the reader.** Arabic/Quranic text always in a naskh face, always at ≥1.25× the Latin size,
   always with a source reference. Never as a background texture, never cropped, never distorted.
   This is the one principle the bolder direction did **not** bend: the hero watermark is `نور`, the
   brand word, not an āyah. Scripture faded behind a search box is not a trade we make (ADR-007).

### 1.1 The three-zone rule

Ornament strength is a function of what shares the surface, not a single global ceiling.

| Zone  | Surface                                                                                             | Alpha                                    |
| ----- | --------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| **1** | Nothing ever sits on it — page-edge bands, divider friezes, muqarnas, the field around an auth card | **14–24%**                               |
| **2** | Display text ≥30px only — hero, `PageHeader`                                                        | **8–10%**, masked to zero under the text |
| **3** | Body copy, form fields, card metadata ≤18px — results grid, filter panel, prose, profile body       | **≤4%**                                  |

Three mechanisms, all of which matter:

- **Mask, don't dim.** `<GeometricPattern fade="vignette">` removes the pattern under the copy, so
  the text composites against the surface colour. A pattern that is absent beats one that is faint.
- **Coverage beats alpha.** `scale=140, strokeWidth=1.5` reads more architectural than
  `scale=80, strokeWidth=1` while covering less area. Bigger, thicker, fewer.
- **Alpha is a token** (`--ornament-ink`, `--ornament-ink-quiet`, `--ornament-ink-strong`,
  `--ornament-gold`, `--ornament-gold-line`), not an `opacity` prop, so stacked layers composite
  predictably and a theme can differ in hue _and_ alpha. On the light theme the tokens are emerald-700
  at 9 / 17 / 24% and gold-600 at 46% (line 70%).

**Zone 3 is not enforced by any test.** axe measures an element's own background, never the layer
behind it, so a pattern under prose is invisible to it. Keeping the results grid and the profile
body clean is a review responsibility.

## 2. Colour — OKLCH tokens

OKLCH because perceptual lightness is uniform: `--emerald-700` on ivory and `--emerald-300` on ink are
guaranteed the same _perceived_ weight, which hue-based HSL ramps cannot promise.

```css
@theme {
  /* Emerald — primary. Hue 164°: jade, not corporate mint. */
  --color-emerald-50: oklch(0.975 0.014 164);
  --color-emerald-100: oklch(0.945 0.03 164);
  --color-emerald-200: oklch(0.895 0.055 164);
  --color-emerald-300: oklch(0.825 0.08 164);
  --color-emerald-400: oklch(0.725 0.105 164);
  --color-emerald-500: oklch(0.63 0.118 164);
  --color-emerald-600: oklch(0.545 0.115 165); /* primary action */
  --color-emerald-700: oklch(0.455 0.098 166);
  --color-emerald-800: oklch(0.375 0.078 167);
  --color-emerald-900: oklch(0.3 0.06 168);
  --color-emerald-950: oklch(0.215 0.042 168); /* Layl base */

  /* Gold — accent. Punctuation only. */
  --color-gold-100: oklch(0.96 0.032 89);
  --color-gold-200: oklch(0.92 0.06 88);
  --color-gold-300: oklch(0.87 0.085 87);
  --color-gold-400: oklch(0.82 0.105 86);
  --color-gold-500: oklch(0.77 0.115 85); /* hairlines, badge stroke */
  --color-gold-600: oklch(0.68 0.11 82); /* AA on ivory */
  --color-gold-700: oklch(0.545 0.098 79); /* the lightest gold that is AA for text */

  /* Sand — warm neutrals. Never a cool grey; cool greys read clinical. */
  --color-sand-50: oklch(0.99 0.004 95); /* page background */
  --color-sand-100: oklch(0.972 0.006 95);
  --color-sand-200: oklch(0.936 0.008 95); /* borders */
  --color-sand-300: oklch(0.88 0.01 95);
  --color-sand-500: oklch(0.63 0.012 100); /* muted text */
  --color-sand-700: oklch(0.42 0.014 130); /* body text */
  --color-sand-900: oklch(0.24 0.018 160); /* headings */

  --color-success: oklch(0.62 0.13 155);
  --color-warning: oklch(0.78 0.13 78);
  --color-danger: oklch(0.58 0.17 27);
  --color-info: oklch(0.62 0.1 232);
}
```

**Semantic layer** (what components actually consume — components never reference a ramp directly):

The light theme is the one presented (ADR-012); the Layl column is the retired `.dark` block, kept
for reversibility and for the Open Graph cards.

| Token                  | Light (presented)                  | Layl (retired)           |
| ---------------------- | ---------------------------------- | ------------------------ |
| `--background`         | `sand-50` warm ivory               | `emerald-950`            |
| `--surface`            | `oklch(0.994 0.006 92)` ivory card | `oklch(0.245 0.030 168)` |
| `--surface-raised`     | `oklch(0.999 0.003 92)`            | `oklch(0.285 0.032 168)` |
| `--surface-sunken`     | `sand-100` parchment               | `oklch(0.195 0.028 168)` |
| `--foreground`         | `sand-900` emerald-black ink       | `oklch(0.955 0.014 95)`  |
| `--heading`            | `emerald-900`                      | = foreground             |
| `--muted-foreground`   | `sand-600` (4.5:1 on every ground) | `oklch(0.72 0.015 140)`  |
| `--border`             | gold-tinted `oklch(0.89 0.036 88)` | `oklch(0.355 0.034 155)` |
| `--input-border`       | `oklch(0.60 0.04 110)` (3:1)       | `oklch(0.55 0.04 140)`   |
| `--primary`            | `emerald-700` (hover `-800`)       | `emerald-400`            |
| `--primary-foreground` | `white`                            | `emerald-950`            |
| `--accent`             | `gold-600`                         | `gold-400`               |
| `--accent-text`        | `gold-700` (AA on every ground)    | `gold-300`               |
| `--focus-ring`         | `emerald-600`                      | `emerald-300`            |

On ink (`surface-ink`, footer and one CTA panel) the same tokens remap: `--primary` becomes
`emerald-400` with dark ink, `--accent-text` becomes `gold-300`, `--heading` becomes ivory.

**Contrast is verified, not assumed.** `tests/unit/contrast.test.ts` converts every OKLCH token to sRGB,
computes WCAG relative luminance, and asserts the shipped foreground/background pairs clear 4.5:1
in every ground the light theme uses (page, card, raised, lacquer crown, parchment, emerald wash, ink)
and against the retired Layl palette. It also asserts that the _banned_ pairs still fail, so nobody
reintroduces them.

It earned its place immediately by catching two live defects:

| Defect                                    | Measured   | Fix                                                                                                                                  |
| ----------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Gold CTA shipped white text on `gold-600` | **1.9:1**  | Gold buttons use dark ink (`emerald-950` on `gold-500`). Dark-on-gold also reads as gold leaf, which is the reference we wanted.     |
| `gold-700` overline on ivory (12px text)  | **4.30:1** | `gold-700` lightness nudged 0.575 → 0.525 (the last 0.02 when the ivory page deepened from L 0.99 to 0.982). Visually imperceptible. |

Gold text is only ever `gold-700` (`--accent-text`) on light grounds and `gold-300` on ink. `gold-500` on ivory is 2.4:1 and is
banned for text — enforced by a test, not a convention.

### Signature gradients

```css
--gradient-dawn: linear-gradient(
  165deg,
  oklch(0.985 0.012 95) 0%,
  oklch(0.955 0.03 150) 45%,
  oklch(0.93 0.045 168) 100%
);
--gradient-mihrab: radial-gradient(
  120% 90% at 50% 0%,
  oklch(0.94 0.05 164 / 0.55) 0%,
  transparent 62%
);
--gradient-gold-rule: linear-gradient(
  90deg,
  transparent,
  var(--color-gold-500) 18%,
  var(--color-gold-300) 50%,
  var(--color-gold-500) 82%,
  transparent
);
```

Three gradients, defined once. No component invents its own — that is how "cheap gradients" happen.

## 3. Typography

| Role                      | Face                                                      | Rationale                                       |
| ------------------------- | --------------------------------------------------------- | ----------------------------------------------- |
| Display                   | **Fraunces** (variable, `wonk 0`, `soft 20`, opsz linked) | Warm editorial serif; heritage without pastiche |
| UI / body                 | **Geist Sans**                                            | Neutral, excellent at 14–16px, wide numerals    |
| Quranic / Arabic passages | **Amiri**                                                 | Proper naskh; the only acceptable face for āyāt |
| Arabic UI (future ur/ar)  | **IBM Plex Sans Arabic**                                  | Matches Geist's tone in RTL                     |
| Numerals in data          | Geist Sans, `font-variant-numeric: tabular-nums`          | Columns must align                              |

All self-hosted via `next/font` with `display: swap` and preloaded subsets — zero layout shift, zero
third-party font request.

**Scale** — shipped as **composite utilities** (`type-display-xl`, `type-display-lg`, `type-h1`,
`type-h2`, `type-h3`, `type-overline`, `type-arabic`), not bare size tokens. A size-only utility silently
loses the display face on anything that isn't an `h1`–`h4`, which we hit within an hour of building the
kitchen sink. Each utility carries family, size, weight, leading and tracking, so the style is correct on
any element.

Fluid via `clamp()` between 375px and 1440px:

```
display-xl  clamp(2.75rem, 1.6rem + 4.8vw, 5rem)      Fraunces 300, tracking -0.03em, lh 0.98
display-lg  clamp(2.25rem, 1.5rem + 3.2vw, 3.75rem)   Fraunces 300, tracking -0.025em, lh 1.05
h1          clamp(1.875rem, 1.4rem + 2vw, 2.75rem)    Fraunces 400
h2          clamp(1.5rem, 1.25rem + 1.1vw, 2rem)      Fraunces 400
h3          1.25rem                                    Geist 600
body-lg     1.125rem / 1.75                            Geist 400
body        1rem / 1.7                                 Geist 400
small       0.875rem / 1.6                             Geist 400
overline    0.75rem, tracking 0.14em, uppercase        Geist 600  ← gold, used above section titles
arabic      1.5rem / 2.1                               Amiri 400, dir=rtl
```

Measure is capped at `65ch` for prose. Headings never exceed `20ch` before wrapping.

## 4. Space, radius, elevation

- **Space**: 4px base — `1,2,3,4,6,8,12,16,20,24,32` (→ 4…128px). Section rhythm: `py-20` mobile,
  `py-32` desktop. Never an arbitrary value in a component.
- **Radius**: `sm 8 · md 12 · lg 16 · xl 24 · 2xl 32 · full`. Cards `xl`, buttons `lg`, inputs `lg`,
  modals `2xl`, avatars `full`.
- **Arch**: the signature shape is an **SVG mask**, not a border-radius. An elliptical corner radius can
  only ever produce a smooth dome; the apex of a real Islamic arch is a _corner_ where two curves meet at
  different tangents. We shipped the radius version first, looked at it, and it read as an egg. The masks
  (`arch-pointed` / `arch-ogee` / `arch-horseshoe` in `globals.css`) scale to any box, so one definition
  serves a 40px avatar frame and a 600px hero panel. Trade-off: a mask clips `box-shadow` and `border`
  too, so arch surfaces rely on fill contrast plus the optional `<Arch bordered>` SVG outline.
- **Elevation** — shadows are warm olive-brown, never black; black shadows on warm ivory read as dirt.
  Six steps, `shadow-xs … shadow-2xl`, each a composite of contact + key + ambient layers, defined per
  theme as `--elevation-*` (retired Layl used near-black emerald at ~3× the alpha) and mapped onto Tailwind's
  `--shadow-*` in `@theme` (ADR-008). `shadow-gold` is the gold glow, used by the gold CTA and by
  `shadow-gold-lift`. Filled buttons use `btn-depth` (a lit top edge plus `shadow-sm`, one
  declaration). Never stack two shadow utilities on one element.

```css
--elevation-md:
  0 1px 2px oklch(0.3 0.05 168 / 0.05), 0 4px 10px -2px oklch(0.3 0.05 168 / 0.07),
  0 14px 28px -10px oklch(0.3 0.05 168 / 0.12);
```

- **Surfaces** (ADR-008) — `bg-background` · `bg-surface-sunken` · `surface-tint` · `surface-ink`.
  `surface-ink` is the deep-emerald band; it remaps every semantic token inside itself, so primitives
  need no variant on it. Text on it is measured against its lightest point (`--ink-glow`) in the
  contrast gate. Sections are separated by a change of surface, not by a frieze.

**Glass** (header, filter bar, floating CTA only — never on a content card, where it hurts readability):
`background: oklch(1 0 0 / 0.72); backdrop-filter: blur(20px) saturate(1.4); border-bottom: 1px solid oklch(1 0 0 / 0.5)`.

## 5. Islamic visual primitives

| Primitive            | Implementation                                                                                   | Used on                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| `<Arch>`             | CSS mask; `variant: pointed \| ogee \| horseshoe`, optional gold stroke. **Clips its children**  | Avatar frames, featured card, empty states                |
| `<MihrabFrame>`      | Draws an arch _behind_ content — clip + gold stroke, `preserveAspectRatio="none"`. Clips nothing | Hero, `PageHeader`, auth field, `/scholars` band          |
| `<GeometricPattern>` | Inline SVG `<pattern>` — 7 motifs, `tone` + `strokeWidth` + `fade` (incl. `vignette`)            | Section backgrounds, hero, footer                         |
| `<EdgeBorder>`       | Repeating band in the page's outer gutters. **`xl:` only, never a negative inset**               | `PublicShell`, auth layout, hero at mid widths            |
| `<GeometricBand>`    | Frieze; `full` or `contained`. Zone 1 by construction. **At most one per page** (ADR-008)        | Where the page changes register                           |
| `<Muqarnas>`         | Layered SVG tiers; `density: quiet \| bold`, `tone`, `seam`. Pair `bold` with a **solid** tone   | Home hero foot only — counts toward the one band per page |
| `<CornerOrnament>`   | Quarter-rosette spandrel; one drawing, four corners by rotation                                  | `PageHeader`, hero, cards, CTA band                       |
| `<SectionFrame>`     | Cartouche / rect frame as a stroked overlay, not a border                                        | Headings that want a frame                                |
| `<CalligraphyMark>`  | `نور` traced from Amiri as outlines. **The brand word, never scripture** — see principle 6       | Hero, footer, CTA band                                    |
| `<GoldRule>`         | 1px gradient hairline, optional centre diamond                                                   | Under section titles, above footer                        |
| `<OrnamentDivider>`  | One khatim/rosette on a gold line. The default section break (ADR-008)                           | Between sections, footer, `PageHeader`                    |
| `<ArabicQuote>`      | Amiri RTL block + translation + source citation                                                  | Hero, quote band, empty states                            |
| `<SanadBadge>`       | Shield outline in gold with tier fill + dated tooltip                                            | Cards, profile hero, search rows                          |

Geometry lives once, in `arch-paths.ts` (silhouettes) and `geometry.ts` (generators). Every
generator is a pure function of its arguments — Cache Components prerenders these, and
`Math.random()` / `Date.now()` are rejected outright.

Ornament is **decorative**: `aria-hidden="true"`, `data-decorative`, `pointer-events-none`, logical
properties only, and excluded from print. Never `aria-label` one — a `<div>`/`<span>` has no role
that supports a name and the label is silently discarded.

Two traps worth carrying (both cost a debugging pass, see ADR-007):

- **A gold edge is `border-color` (`edge-gold`), not `box-shadow`.** Two box-shadow utilities on one
  element do not compose; the later declaration wins and the other vanishes.
- **The pattern id encodes every geometry-affecting prop.** `fill="url(#id)"` resolves to the first
  match in the document, so two planes differing only in `strokeWidth` would silently share one.

## 6. Motion

```ts
export const ease = {
  out: [0.16, 1, 0.3, 1], // primary — expressive settle
  inOut: [0.65, 0, 0.35, 1],
  soft: [0.25, 0.46, 0.45, 0.94],
} as const;

export const duration = { fast: 0.18, base: 0.32, slow: 0.55, reveal: 0.7 } as const;
```

| Interaction       | Spec                                                                    |
| ----------------- | ----------------------------------------------------------------------- |
| Scroll reveal     | `y: 24 → 0`, `opacity: 0 → 1`, 0.7s `ease.out`, once, threshold 0.15    |
| Stagger children  | 60ms, capped at 8 items (beyond that it reads as lag, not choreography) |
| Card hover        | `y: -4`, shadow `md → lg`, 0.24s; arch sweep highlight travels 0.5s     |
| Button press      | `scale: 0.97`, 0.12s                                                    |
| Page transition   | Exit `opacity 0` 0.18s → enter `opacity 0→1, y 12→0` 0.32s              |
| Counter           | 1.6s `easeOutExpo`, triggers once on first intersection                 |
| Floating geometry | `y: ±12px`, 7–11s loop, desaturated, `will-change: transform`           |
| Modal             | `scale 0.96→1` + backdrop blur ramp, 0.28s                              |

**CSS-first** (ADR-008). Hover, press and entrance are CSS utilities so that callers stay server
components: `lift` / `lift-gold` (card hover), `press`, `sheen` and `btn-depth` (inside `<Button>`),
`link-underline`, `enter-fade-up` / `enter-rise` (via `<Enter>`), and `reveal-on-scroll` (a
scroll-driven reveal that needs no JS). Each has its own reduced-motion branch. The full table of
what to use when is at the top of `src/shared/motion/variants.ts`.

**Reduced motion is enforced structurally**, not per-component: the `<Reveal>`/`<Stagger>`/`<CountUp>`
primitives each call `usePrefersReducedMotion()` (hydration-safe, `shared/motion/use-reduced-motion.ts`) and degrade to an instant, fully-visible state. Ambient loops
stop entirely. Because all motion flows through these primitives (D11), a component physically cannot
ship an unguarded animation.

## 7. Wireframes

### 7.1 Home (desktop ≥1280px)

```
┌──────────────────────────────────────────────────────────────────────────┐
│ ☾ NOOR    Find Scholars  Services  How it works  About        [Log in]   │ glass, 72px
│                                                        [Become a Scholar]│ solidifies on scroll
├──────────────────────────────────────────────────────────────────────────┤
│  ░░ gradient-dawn + 8-fold rosette @3% + 3 floating geometric glyphs ░░   │
│                                                                          │
│              ╭──────────────── arch frame ────────────────╮              │
│              │   ﴿ وَقُل رَّبِّ زِدْنِي عِلْمًا ﴾   Amiri, gold  │              │
│              │   "My Lord, increase me in knowledge" 20:114│             │
│              ╰────────────────────────────────────────────╯              │
│                                                                          │
│            Find a trusted Hafiz, Imam or                                 │  display-xl
│                Islamic teacher near you                                  │  "trusted" in gold
│      Verified credentials. Real reviews. 2,400+ scholars, 180 cities.    │  body-lg muted
│                                                                          │
│   ┌────────────────────────────────────────────────────────────────┐    │  elevated glass card
│   │ 🕌 Category ▾ │ 📍 City or state… │ 🔍 Find scholars           │    │  radius-2xl, shadow-lg
│   └────────────────────────────────────────────────────────────────┘    │
│      Popular:  Hafiz · Tarawih Imam · Quran teacher (online) · Qari      │  chips
│                                                                          │
│   [ Find a Hafiz ]   [ Browse Teachers ]   [ Become a Scholar → ]        │
├──────────────────────────────────────────────────────────────────────────┤
│  ── gold rule ──                                                         │
│   2,431 Verified      180 Cities        12 Services      4.8★ Avg        │  CountUp on view
├──────────────────────────────────────────────────────────────────────────┤
│  overline: HOW IT WORKS                                                  │
│  [ I'm looking for a scholar ] [ I am a scholar ]     ← tabbed           │
│   ①  Search & filter    ②  Send an enquiry     ③  Confirm & begin        │  arch-topped cards
├──────────────────────────────────────────────────────────────────────────┤
│  overline: FEATURED SCHOLARS                              View all →     │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐                    │
│  │ ╭──╮ 🛡  │ │          │ │          │ │          │  ← arch avatar +    │
│  │ │  │     │ │          │ │          │ │          │    Sanad badge     │
│  │ Hafiz Bilal│ Qari Ahmed│ Mufti Zaid│ Ustadha N.│                     │
│  │ Lucknow, UP│           │           │           │                     │
│  │ Hafiz·Qari │           │           │           │  ← title pills      │
│  │ 8 yrs · 4.9★ (32)      │           │           │                     │
│  │ ₹15–20k/mo │           │           │           │                     │
│  │ [View profile]         │           │           │                     │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘   ← snap carousel  │
├──────────────────────────────────────────────────────────────────────────┤
│  ~~~~~~~~~~~~~~~~ muqarnas divider ~~~~~~~~~~~~~~~~                      │
│  overline: BROWSE BY CITY                                                │
│  ┌────────┬────────┬────────┬────────┬────────┬────────┐                │
│  │Lucknow │Hyderabad│ Delhi │Mumbai  │Kolkata │Bhopal  │  n scholars    │
│  └────────┴────────┴────────┴────────┴────────┴────────┘                │
├──────────────────────────────────────────────────────────────────────────┤
│  TESTIMONIALS — 3 arch-topped quote cards, soft emerald tint             │
├──────────────────────────────────────────────────────────────────────────┤
│  FAQ — accordion, 8 items, FAQPage JSON-LD                              │
├──────────────────────────────────────────────────────────────────────────┤
│  CTA band: gradient-mihrab + pattern                                     │
│    "Are you a Hafiz, Alim or Qari?"   [ Create your free profile → ]     │
├──────────────────────────────────────────────────────────────────────────┤
│  FOOTER — 4 cols + newsletter + Hijri date + gold rule + social          │
└──────────────────────────────────────────────────────────────────────────┘
```

### 7.2 Search / browse

```
┌──────────────────────────────────────────────────────────────────────────┐
│ header (glass)                                                           │
│ ┌ compact search bar ────────────────────────────────┐  sticky below hdr │
│ │ Hafiz ▾ │ Lucknow, UP │ 🔍 │  Sort: Relevance ▾    │                   │
│ └──────────────────────────────────────────────────────┘                 │
│ Active: [Verified ×] [Online ×] [Urdu ×] [≤₹20k ×]        Clear all      │
├────────────────┬─────────────────────────────────────────────────────────┤
│ FILTERS  (280) │  247 scholars in Lucknow            ⊞ Grid  ☰ List      │
│ ▸ Category     │  ┌─────────────────────────────────────────────────┐    │
│   ☑ Hafiz  412 │  │ ╭────╮  Hafiz Bilal Ahmed        🛡 Sanad Verified│   │
│   ☐ Qari   210 │  │ │ 📷 │  Lucknow, Uttar Pradesh                   │   │
│   ☐ Mufti   88 │  │ ╰────╯  Hafiz · Qari · Imam                      │   │
│ ▸ Services     │  │         8 yrs · Urdu, Arabic, Hindi              │   │
│ ▸ Location     │  │         ★ 4.9 (32)   Online + Offline            │   │
│   radius ●──   │  │         ₹15,000–20,000 / month                   │   │
│ ▸ Language     │  │         [ View profile ]  [ Send enquiry ]  ♡    │   │
│ ▸ Experience   │  └─────────────────────────────────────────────────┘    │
│ ▸ Teaches      │  … 23 more                                              │
│   ○ Male       │                                                         │
│   ○ Female     │  ── gold rule ──                                        │
│   ● Both       │  Related: Hafiz in Kanpur · Qari in Lucknow · …          │
│ ▸ Verified ⬤   │  [ Load more ]     ← real pagination in URL for SEO     │
│ ▸ Salary ●──●  │                                                         │
│ ▸ Rating       │                                                         │
└────────────────┴─────────────────────────────────────────────────────────┘
Mobile: filters become a bottom sheet; sticky "Filters (4)" pill above the fold.
```

### 7.3 Scholar profile

```
┌──────────────────────────────────────────────────────────────────────────┐
│  ░ gradient-mihrab + pattern ░                                           │
│   ╭─ arch frame ─╮                                                       │
│   │   photo      │   Hafiz Bilal Ahmed          🛡 Sanad Verified        │
│   │              │   Hafiz · Qari · Imam                                 │
│   ╰──────────────╯   📍 Lucknow, UP · 🗣 Urdu, Arabic, Hindi · 8 yrs     │
│                      ★ 4.9 (32 reviews) · Responds in ~4h                │
│                      [ Send enquiry ]  [ Request callback ]  [ ♡ ] [ ⇪ ] │
├──────────────────────────────────────────┬───────────────────────────────┤
│ About                                    │  ┌─ sticky enquiry card ───┐  │
│   bio prose, 65ch                        │  │ From ₹15,000 / month    │  │
│                                          │  │ Service ▾               │  │
│ ── gold rule ──                          │  │ Mode: ● Online ○ In-person│ │
│ Credentials                              │  │ Preferred dates         │  │
│   ✓ Hifz — Darul Uloom Nadwa (2016)  🛡  │  │ Message…                │  │
│   ✓ Alimiyat — Jamia … (2020)        🛡  │  │ [ Send enquiry ]        │  │
│   (🛡 = document reviewed by Noor)        │  │ Contact shared once     │  │
│                                          │  │ the scholar accepts.    │  │
│ Services & rates                         │  └─────────────────────────┘  │
│   Imamat · Tarawih · Hifz revision …     │                               │
│   [teaches: boys & girls] [online+offline]│                              │
│                                          │                               │
│ Availability                             │                               │
│   Mon–Fri 5–8pm · Sat 9am–1pm (IST)      │                               │
│                                          │                               │
│ Video introduction  (lazy facade)        │                               │
│                                          │                               │
│ Reviews (32)  ★4.9                       │                               │
│   Knowledge 5.0 ▓▓▓▓▓  Punctuality 4.8 ▓▓▓▓░                            │
│   review cards + scholar replies                                         │
├──────────────────────────────────────────┴───────────────────────────────┤
│  Similar scholars in Lucknow  →  4 cards                                 │
└──────────────────────────────────────────────────────────────────────────┘
Mobile: enquiry card → sticky bottom bar [From ₹15,000/mo] [Send enquiry].
```

### 7.4 Scholar dashboard

```
┌───────────────┬──────────────────────────────────────────────────────────┐
│ ☾ NOOR        │  Assalamu alaikum, Bilal            🔔 3   [avatar ▾]    │
│               ├──────────────────────────────────────────────────────────┤
│ ◉ Overview    │  ┌── Profile strength ─────────────────────────────┐     │
│ ▤ Requests 3  │  │  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░  72%                        │     │
│ ✉ Messages 1  │  │  Next: add your intro video (+12%)   [ Do it → ]│     │
│ ★ Reviews     │  └────────────────────────────────────────────────┘     │
│ ▦ Availability│  ┌─ Sanad ────────────────────────────────────────┐      │
│ 🗎 Documents   │  │ 🛡 Documents under review — submitted 2 days ago│     │
│ ⚙ Settings    │  └────────────────────────────────────────────────┘      │
│               │   Views 1,204   Enquiries 18   Response 92%   ★4.9       │
│ ─────────     │  ── gold rule ──                                         │
│ Listed  ⬤     │  New requests                                            │
│ (toggle)      │  ┌──────────────────────────────────────────────┐        │
│               │  │ Tarawih Imam · Ramadan 1447 · Masjid-e-Noor  │        │
│               │  │ Lucknow · ₹25,000 · in 2 hours               │        │
│               │  │ [ Accept ] [ Decline ] [ Ask a question ]    │        │
│               │  └──────────────────────────────────────────────┘        │
└───────────────┴──────────────────────────────────────────────────────────┘
```

### 7.5 Admin — verification adjudication

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Verification queue  (14 pending · 3 breaching SLA)         [Oldest ▾]    │
├───────────────────────────────┬──────────────────────────────────────────┤
│  DOCUMENT VIEWER              │  Hafiz Bilal Ahmed · joined 12 Mar 2026  │
│  ┌─────────────────────────┐  │  Claims: Hafiz, Qari, Imam               │
│  │                         │  │  ── Checklist ──                          │
│  │   hifz_certificate.pdf  │  │  ☐ Name matches document                 │
│  │   (signed URL, 60s)     │  │  ☐ Institution in registry ✓ Nadwatul U. │
│  │   watermarked           │  │  ☐ Dates plausible (2016)                │
│  │                         │  │  ☐ No duplicate photo/phone signal ✓     │
│  └─────────────────────────┘  │  ── Signals ──                            │
│  [1/3] hifz · alim · govt_id  │  ⚠ Phone matches 1 other account          │
│  ⊕ zoom  ⟲ rotate             │  ── Decision ──                           │
│                               │  [ ✓ Approve ] [ ? More info ] [ ✕ Reject]│
│                               │  Reason ▾  Notes (staff-only)             │
└───────────────────────────────┴──────────────────────────────────────────┘
```

### 7.6 Mobile home (375px)

```
┌───────────────────────┐
│ ☾ NOOR          ☰     │
├───────────────────────┤
│  ░ dawn + pattern ░   │
│   ╭─ arch ─╮          │
│   │ āyah   │          │
│   ╰────────╯          │
│  Find a trusted       │
│  Hafiz near you       │
│                       │
│ ┌───────────────────┐ │
│ │ 🕌 Category     ▾ │ │
│ │ 📍 City         ▾ │ │
│ │ [  Find scholars ]│ │
│ └───────────────────┘ │
│ Hafiz · Tarawih · … → │
├───────────────────────┤
│  2,431   180    4.8★  │
│ Verified Cities Rating│
├───────────────────────┤
│ Featured →  swipe     │
│ ┌─────────┐┌────────  │
│ │ card    ││ card     │
│ └─────────┘└────────  │
├───────────────────────┤
│ How it works (3 steps)│
│ Cities grid (2 col)   │
│ Testimonials (swipe)  │
│ FAQ                   │
│ CTA band              │
│ Footer                │
└───────────────────────┘
Tap targets ≥44px. Bottom-safe-area padding on sticky CTAs.
```

## 8. Accessibility contract

- Focus ring: `2px --ring` + `2px` offset, visible on **every** interactive element, never removed.
- All icon-only controls carry `aria-label`; decorative geometry is `aria-hidden`.
- Filter panel is a `<form>` with real `<fieldset>/<legend>`; it works with JS disabled (submits to URL).
- Search results announce via `aria-live="polite"`: "247 scholars found in Lucknow".
- Modals: focus trap, `Esc` closes, focus returns to the trigger.
- Carousels are keyboard-navigable and expose all items to screen readers regardless of visual scroll.
- Colour never carries meaning alone — verification status is badge **+ label**, not badge colour alone.
- Arabic blocks carry `lang="ar" dir="rtl"`.
- Reduced motion honoured (§6). Reduced transparency drops glass to a solid surface.


## Redesign v3 — Madinah green (ADR-013)

Refines ADR-012. Ground is a cool off-white `#f6f8f3`, surfaces white, primary green `#0b6b4b`, gold `#c19a3e`
(text `#7a5c12`, on green `#ecd083`), mint tint `#e4f1ea`, lines `#dbe3d8`. Body type is Figtree 18px/1.6,
display is Fraunces 500, Arabic is Amiri. Buttons are 56px (48px `sm`) with 14px radius; cards 18px with a 1px
border. Shared motifs live in `src/shared/islamic/`: `TileBand`, `ArchPhoto`, `PhotoCard`.
