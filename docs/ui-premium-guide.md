# UI premium guide — for the page-group redesigns

The foundation layer is done: tokens, motion, primitives, layout, ornament. Your job is to compose
it, not to extend it. If you need a new primitive, add it to `src/shared/` **and** to
`/kitchen-sink`. Never inline a one-off. Read ADR-008 for the reasons; this file covers the how.
Everything in `AGENTS.md` still applies.

Look at **`/kitchen-sink`** first. It renders every item below in both themes.

## 1. Tokens

| Need                 | Use                                                                                              | Not                                       |
| -------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| Section ground       | `Section tone="default" \| "sunken" \| "tint" \| "ink"`                                          | a frieze between sections                 |
| Dramatic band        | `surface-ink` (+ `grain`)                                                                        | `bg-emerald-900`, a hand-made gradient    |
| Soft wash            | `surface-tint` (sections), `bg-tint` (one element)                                               | `bg-primary-subtle` on a whole section    |
| Elevation            | `shadow-xs … shadow-2xl` (6 steps, theme-aware)                                                  | two shadow utilities on one element       |
| Gold glow            | `shadow-gold`, or `shadow-gold-lift` (complete hover shadow)                                     | `shadow-lg shadow-gold` together          |
| Section title        | `type-section` (via `Section`)                                                                   | `text-4xl font-display`                   |
| Lede                 | `type-lede text-subtle-foreground`                                                               | `text-lg text-muted-foreground max-w-2xl` |
| Gold display word    | `text-gradient-gold`, **on ink or Layl only**                                                    | on ivory (fails AA)                       |
| Emerald display word | `text-gradient-emerald`, on light only                                                           |                                           |
| Radius               | cards `rounded-xl`, buttons/inputs `rounded-lg`, modals `rounded-2xl`, hero panels `rounded-3xl` | arbitrary radii                           |

**How `surface-ink` works.** It remaps every semantic token inside itself: `--foreground`,
`--muted-foreground`, `--primary` (which becomes emerald-400 with dark ink), `--accent-text`,
`--focus-ring` and the ornament tones. So `<Button>`, `<Badge>`, `<Card>`, `type-overline`,
`<GoldRule>` and `text-muted-foreground` all render correctly on it as written. **Do not add
`text-white` or a `dark:`-style override inside ink.** If something looks wrong there, it is reading a
raw ramp; switch it to the semantic token. All of it is measured in `tests/unit/contrast.test.ts`.

Budget: at most **one or two ink bands per page**. `PageHeader` and the footer already use ink, so on
most interior pages that leaves one, typically the closing CTA.

## 2. Layout

```tsx
import { Section, SectionHeading, Eyebrow } from '@/shared/layout/section';
import { PageHeader, DashboardHeader } from '@/shared/layout/page-header';

<PageHeader                       // interior-page hero; ink by default, tone="light" for quiet pages
  overline="For scholars"
  title="Be found by the people already looking for you"
  description="Around fifteen minutes on your phone."
>
  <div className="flex flex-col gap-3 sm:flex-row">   {/* children: CTAs, a search form, chips */}
    <Button asChild size="xl" shape="pill" variant="gold">
      <Link href="/signup?role=scholar">Create your free profile <ArrowRight data-icon="trailing" /></Link>
    </Button>
    <Button asChild size="xl" shape="pill" variant="outline"><Link href="/about#sanad">How it works</Link></Button>
  </div>
</PageHeader>

<Section overline="How it works" title="Three steps, whichever side you are on" rule="ornament">
  …                                // header rises in on scroll (CSS); reveal={false} to opt out
</Section>

<Section tone="tint" align="start" overline="Featured" title="Verified, and ready"
  action={<Button asChild variant="outline" size="sm"><Link href="/scholars">View all <ArrowRight data-icon="trailing" /></Link></Button>}>
  …
</Section>

<Section tone="ink" spacing="lg" overline="For scholars"
  title={<>Are you a Hafiz, Qari, <span className="text-gradient-gold">Alim or Mufti?</span></>}>
  …
</Section>
```

- `spacing`: `md` (default) for an ordinary band, `lg` for a band that opens a new part of the page,
  `sm` for a band that follows on tightly, `none` when you own the padding.
- `rule`: `"ornament"` (khatim on a line), `true` (gold rule), `"sweep"` (animated, but client JS).
- `titleSize="compact"` for a section nested inside a page that already has a big title.
- `SectionHeading` is the same header with no band around it (two-column layouts, panels).
  `Eyebrow` is the gold overline with its leader lines.
- Dashboards use `DashboardHeader` (now with an optional `overline`), **not** `PageHeader`.

**Rhythm.** Alternate grounds: `default → tint → default → ink`. Two adjacent sections should never
share a ground and a frieze both. Pick one separator.

## 3. Primitives

```tsx
<Button>Primary</Button>                    // depth + sheen + press, built in
<Button variant="gold">One per view</Button> // dark ink on gold; the single gold surface
<Button variant="outline" | "secondary" | "ghost" | "link" | "destructive" />
<Button size="sm" | "md" | "lg" | "xl" | "icon" | "icon-sm" shape="pill" />
<ArrowRight data-icon="trailing" />         // trailing icons nudge on hover

<Card />                                    // default: border + shadow-sm
<Card variant="elevated" | "raised" | "tint" | "ink" | "flat" | "glass" | "arch" />
<Card interactive />                        // lift + gold edge + gold glow (featured items)
<Card interactive="subtle" />               // lift, neutral — dense grids (results, dashboards)
<Card frame="hover" />                      // gold edge on hover/focus-within only
<CardIcon><Search /></CardIcon>  <CardEyebrow>Step 1</CardEyebrow>  <CardTitle />

<Badge variant="primary" size="sm|md|lg" dot />   // states something
<Chip asChild><Link href="/scholars?title=hafiz">Hafiz</Link></Chip>  // goes somewhere
<Chip variant="active" | "quiet" />

<FieldGroup>
  <Label htmlFor="x">Phone</Label>
  <Input id="x" aria-invalid={!!err} aria-describedby="x-err" />
  {err ? <FieldError id="x-err">{err}</FieldError> : <FieldHint>…</FieldHint>}
</FieldGroup>

<Skeleton className="h-4 w-3/5" />  <SkeletonText lines={3} />   // shimmer; mirror real geometry
```

All existing props still work. Nothing was renamed.

## 4. Motion — pick from this table, nothing else

| Intent                     | Use                                                          | Notes                                                       |
| -------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------- |
| Hero / page entrance       | `<Enter step={n}>`                                           | CSS, server-safe; 80 ms per step                            |
| Hero headline (LCP)        | `<Enter lcp as="h1">`                                        | transform only, never fades                                 |
| Reveal on scroll           | `className="reveal-on-scroll"`                               | CSS scroll-driven, no JS, never hidden pre-hydration        |
| Ordered / once-only reveal | `<Reveal>`                                                   | client                                                      |
| Grid or list cascade       | `<Stagger as="ul" itemAs="li" itemClassName="h-full">`       | client; ≤8 staggered                                        |
| Card hover                 | `Card interactive` / `className="lift"`                      | CSS; `translate`, not `transform`                           |
| Press on a non-Button      | `press`                                                      | CSS                                                         |
| Nav / footer links         | `link-underline`                                             | gold line grows from centre; `aria-current="page"` holds it |
| Statistics                 | `<CountUp to={2431} />`                                      | client                                                      |
| Section-break rule         | `<SweepRule diamond />`                                      | client                                                      |
| Ornament drawing           | `<DrawnPaths>`                                               | client                                                      |
| Ornament depth             | `<Parallax>` (ornament only, never text), `<FloatingGlyphs>` | client                                                      |

Rules:

- **Prefer CSS rows.** They keep your component a server component. Importing a client primitive puts
  its chunk on the route even when it doesn't render (AGENTS.md, client chunking).
- **Don't** put `reveal-on-scroll` or `<Reveal>` on the LCP element or on anything above the fold.
  Use `<Enter>`.
- **Don't** wrap a whole results grid in `<Stagger>`. Results arrive by URL navigation and should
  just appear. Stagger is for marketing and dashboard tiles.
- **Never** hand-write `transition`/`@keyframes`/`motion.div` in a page. If no row above fits,
  add the primitive to `src/shared/motion/` and document it in `variants.ts`.
- Durations and easing come from `--duration-*` / `--ease-out-expressive` (CSS) or
  `duration` / `ease` (JS). There are no other values.

## 5. Ornament (ADR-007 zones + ADR-008 frequency)

- **Between sections:** a change of `tone`, or `<OrnamentDivider />`. Not a band.
- **Full-bleed band (`GeometricBand`, `Muqarnas`): at most one per page**, where the page changes
  register. `GeometricBand width="contained" height="xs"` is the quiet form.
- Zone rules are unchanged. Behind display text use `tone="ink-quiet"` with `fade="vignette"`.
  Behind body copy, form fields, cards and results: **none.** Nothing enforces Zone 3; you do.
- No negative insets. `EdgeBorder` stays `xl:` only. Use `edge-gold` for a gold border, never a
  box-shadow. Never put `overflow-hidden` on a `Card`.
- Current state (for you to fix): the home page still has a strapwork band, two muqarnas and a
  muqarnas-topped CTA band; `/scholars` has a band under its hero; the profile hero has a muqarnas;
  `cta-band.tsx` is still the dawn wash. Bring each page down to the one-band budget.

## 6. Do / don't

- **Do** use semantic tokens only (`bg-surface`, `text-subtle-foreground`). Inside ink they remap.
- **Do** keep text at `text-subtle-foreground` (ledes) or `text-muted-foreground` (metadata). Never
  dim with `opacity-*`, which defeats the contrast tokens.
- **Do** use `ps-*/pe-*/start/end`. Physical `pl/pr/left/right` fails review (AGENTS.md non-negotiable 8).
- **Don't** `aria-label` a `div`/`span`. **Don't** add `dangerouslySetInnerHTML`.
- **Don't** add a new colour pairing without adding it to `tests/unit/contrast.test.ts`, in both
  themes. If it fails, change the colour.
- **Verify** in a painted browser at 1440 and 412, both themes (`localStorage.theme = 'dark'` then
  reload). For full-page screenshots, launch the context with `reducedMotion: 'reduce'`, or
  below-the-fold `reveal-on-scroll` content captures as blank. Check
  `scrollWidth <= clientWidth + 2` at 412px. Run axe per AGENTS.md (one run per page load).
