import type { Metadata } from 'next';
import { ArrowRight, BookOpen, MapPin, Search, ShieldCheck, Star } from 'lucide-react';

import { SCHOLAR_TITLES, VERIFICATION_LEVELS, type VerificationLevel } from '@/config/site';
import { Arch } from '@/shared/islamic/arch';
import { ArchPhoto } from '@/shared/islamic/arch-photo';
import { PhotoCard } from '@/shared/islamic/photo-card';
import { TileBand } from '@/shared/islamic/tile-band';
import { ARCH_PATHS, ARCH_VIEWBOX } from '@/shared/islamic/arch-paths';
import { ArabicQuote } from '@/shared/islamic/arabic-quote';
import { CalligraphyMark } from '@/shared/islamic/calligraphy-mark';
import { CornerOrnament, type OrnamentTone } from '@/shared/islamic/corner-ornament';
import { CrescentMark } from '@/shared/islamic/crescent-mark';
import { EdgeBorder, type EdgeMotif } from '@/shared/islamic/edge-border';
import { GeometricBand } from '@/shared/islamic/geometric-band';
import { GeometricPattern, type PatternMotif } from '@/shared/islamic/geometric-pattern';
import { GoldRule } from '@/shared/islamic/gold-rule';
import { MihrabFrame } from '@/shared/islamic/mihrab-frame';
import { OrnamentDivider } from '@/shared/islamic/ornament-divider';
import { Muqarnas } from '@/shared/islamic/muqarnas';
import { Bismillah } from '@/shared/islamic/bismillah';
import { SignatureDivider } from '@/shared/islamic/signature-divider';
import { SanadBadge } from '@/shared/islamic/sanad-badge';
import { SectionFrame } from '@/shared/islamic/section-frame';
import { Container } from '@/shared/layout/container';
import { DashboardHeader, PageHeader } from '@/shared/layout/page-header';
import { Section, SectionHeading } from '@/shared/layout/section';
import { CountUp } from '@/shared/motion/count-up';
import { DrawnPaths } from '@/shared/motion/draw-in';
import { Enter } from '@/shared/motion/enter';
import { Reveal } from '@/shared/motion/reveal';
import { Stagger } from '@/shared/motion/stagger';
import { SweepRule } from '@/shared/motion/sweep-rule';
import { Badge, Chip } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardEyebrow,
  CardHeader,
  CardIcon,
  CardTitle,
} from '@/shared/ui/card';
import {
  FieldError,
  FieldGroup,
  FieldHint,
  Input,
  Label,
  Select,
  Textarea,
} from '@/shared/ui/field';
import { Skeleton, SkeletonText } from '@/shared/ui/skeleton';
import { ChoiceDemo } from './choice-demo';

export const metadata: Metadata = {
  title: 'Kitchen sink',
  description: 'Every Noor design primitive on the light ivory, emerald and gold theme.',
  robots: { index: false, follow: false },
};

// Written out in full rather than composed: Tailwind extracts class names
// statically, so `bg-${ramp}-${step}` would produce no CSS at all.
const RAMPS = {
  emerald: [
    ['emerald-50', 'bg-emerald-50'],
    ['emerald-100', 'bg-emerald-100'],
    ['emerald-200', 'bg-emerald-200'],
    ['emerald-300', 'bg-emerald-300'],
    ['emerald-400', 'bg-emerald-400'],
    ['emerald-500', 'bg-emerald-500'],
    ['emerald-600', 'bg-emerald-600'],
    ['emerald-700', 'bg-emerald-700'],
    ['emerald-800', 'bg-emerald-800'],
    ['emerald-900', 'bg-emerald-900'],
    ['emerald-950', 'bg-emerald-950'],
  ],
  gold: [
    ['gold-50', 'bg-gold-50'],
    ['gold-100', 'bg-gold-100'],
    ['gold-200', 'bg-gold-200'],
    ['gold-300', 'bg-gold-300'],
    ['gold-400', 'bg-gold-400'],
    ['gold-500', 'bg-gold-500'],
    ['gold-600', 'bg-gold-600'],
    ['gold-700', 'bg-gold-700'],
    ['gold-800', 'bg-gold-800'],
    ['gold-900', 'bg-gold-900'],
  ],
  sand: [
    ['sand-50', 'bg-sand-50'],
    ['sand-100', 'bg-sand-100'],
    ['sand-200', 'bg-sand-200'],
    ['sand-300', 'bg-sand-300'],
    ['sand-400', 'bg-sand-400'],
    ['sand-500', 'bg-sand-500'],
    ['sand-600', 'bg-sand-600'],
    ['sand-700', 'bg-sand-700'],
    ['sand-800', 'bg-sand-800'],
    ['sand-900', 'bg-sand-900'],
    ['sand-950', 'bg-sand-950'],
  ],
} as const;

const SEMANTIC = [
  ['background', 'bg-background'],
  ['surface', 'bg-surface'],
  ['surface-raised', 'bg-surface-raised'],
  ['surface-sunken', 'bg-surface-sunken'],
  ['foreground', 'bg-foreground'],
  ['heading', 'bg-heading'],
  ['muted-foreground', 'bg-muted-foreground'],
  ['input-border', 'bg-input-border'],
  ['primary', 'bg-primary'],
  ['primary-subtle', 'bg-primary-subtle'],
  ['accent', 'bg-accent'],
  ['accent-subtle', 'bg-accent-subtle'],
  ['border', 'bg-border'],
  ['tint', 'bg-tint'],
  ['ink', 'surface-ink'],
] as const;

const ELEVATION = [
  ['shadow-xs', 'shadow-xs'],
  ['shadow-sm', 'shadow-sm'],
  ['shadow-md', 'shadow-md'],
  ['shadow-lg', 'shadow-lg'],
  ['shadow-xl', 'shadow-xl'],
  ['shadow-2xl', 'shadow-2xl'],
] as const;

const TONES = ['default', 'parchment', 'tint', 'ink'] as const;
const TONE_SURFACE: Record<(typeof TONES)[number], string> = {
  default: 'bg-background',
  parchment: 'surface-parchment',
  tint: 'surface-tint',
  ink: 'surface-ink grain',
};

const MOTIFS: PatternMotif[] = [
  'rosette8',
  'rosette12',
  'girih',
  'zellige',
  'strapwork',
  'islimi',
  'stars',
];

const EDGE_MOTIFS: EdgeMotif[] = ['chain', 'lozenge', 'kufic'];

/* Ornament tones read as a text colour, so a swatch has to show the ornament
   itself rather than a filled block — the tokens carry alpha, and a flat chip
   would just show whatever is behind it. */
const ORNAMENT_TONES: OrnamentTone[] = ['ink-quiet', 'ink', 'ink-strong', 'gold'];

function Swatch({ label, className }: { label: string; className: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className={`h-14 rounded-lg border border-border ${className}`} />
      <span className="font-mono text-[0.6875rem] text-muted-foreground">{label}</span>
    </div>
  );
}

export default function KitchenSinkPage() {
  return (
    <main id="main" className="pb-32">
      {/* ── Header — the real PageHeader, ink tone ─────────────────────────── */}
      <PageHeader
        overline="Noor · kitchen sink"
        title="Design primitives"
        description="Every token, primitive and motion behaviour in one place. Warm ivory, rich emerald and gold is the only theme the site presents (ADR-012) — this page is the M0 exit gate."
        tone="light"
      >
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button size="lg" variant="gold" shape="pill">
            Gold CTA <ArrowRight data-icon="trailing" />
          </Button>
          <Button size="lg" variant="primary" shape="pill">
            Primary
          </Button>
          <Button size="lg" variant="outline" shape="pill">
            Outline
          </Button>
        </div>
      </PageHeader>

      {/* ── Colour ─────────────────────────────────────────────────────────── */}
      <Section
        overline="Foundation"
        title="Colour"
        description="OKLCH ramps so perceptual lightness is uniform. Components consume the semantic layer only — never a raw ramp."
        align="start"
        rule
      >
        <div className="flex flex-col gap-10">
          {(Object.keys(RAMPS) as (keyof typeof RAMPS)[]).map((ramp) => (
            <div key={ramp} className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold capitalize">{ramp}</h3>
              <div className="grid grid-cols-4 gap-3 sm:grid-cols-6 lg:grid-cols-11">
                {RAMPS[ramp].map(([label, cls]) => (
                  <Swatch key={label} label={label} className={cls} />
                ))}
              </div>
            </div>
          ))}
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold">Semantic</h3>
            <div className="grid grid-cols-4 gap-3 sm:grid-cols-10">
              {SEMANTIC.map(([label, cls]) => (
                <Swatch key={label} label={label} className={cls} />
              ))}
            </div>
          </div>
        </div>
      </Section>

      {/* ── Surfaces & elevation ───────────────────────────────────────────── */}
      <Section
        overline="Foundation"
        title="Surfaces & elevation"
        description="Six warm-tinted shadow steps, each one composite of contact, key and ambient layers — and four grounds a section can sit on: ivory, parchment, emerald wash, and deep-emerald ink (the footer and at most one CTA panel per page). Separate sections by surface, not by a frieze."
        align="start"
        rule
      >
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
          {ELEVATION.map(([label, cls]) => (
            <div
              key={label}
              className={`grid h-28 place-items-center rounded-xl border border-border/60 bg-surface ${cls}`}
            >
              <span className="font-mono text-xs text-muted-foreground">{label}</span>
            </div>
          ))}
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {TONES.map((tone) => (
            <div
              key={tone}
              className={`relative flex flex-col gap-4 overflow-hidden rounded-xl border border-border p-6 ${TONE_SURFACE[tone]}`}
            >
              <span className="type-overline">tone=&quot;{tone}&quot;</span>
              <p className="font-display text-2xl leading-tight text-foreground">
                Verified, and ready
              </p>
              <p className="text-sm text-muted-foreground">
                Muted text, measured against this ground.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="primary">Hafiz</Badge>
                <Badge variant="gold">Featured</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm">Primary</Button>
                <Button size="sm" variant="outline">
                  Outline
                </Button>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 max-w-prose text-sm text-muted-foreground">
          <code className="font-mono">surface-ink</code> remaps every semantic token inside it, so
          the same Button and Badge render correctly with no variant of their own. Every pairing is
          measured in <code className="font-mono">tests/unit/contrast.test.ts</code>.
        </p>
      </Section>

      {/* ── Typography ─────────────────────────────────────────────────────── */}
      <Section overline="Foundation" title="Typography" align="start" spacing="sm" rule>
        <div className="flex flex-col gap-6">
          <p className="type-display-xl">Display XL — Fraunces</p>
          <p className="type-display-lg">Display LG — heritage without pastiche</p>
          <p className="type-section">Section — every section title</p>
          <h1 className="type-h1">Heading 1 — find a trusted Hafiz</h1>
          <h2 className="type-h2">Heading 2 — verified credentials</h2>
          <h3 className="type-h3">Heading 3 — Figtree semibold</h3>
          <p className="prose-measure text-lg leading-relaxed text-subtle-foreground">
            Body large. Measure is capped at 65 characters, because a line longer than that costs
            the reader a beat to find the next one.
          </p>
          <p className="type-lede text-subtle-foreground">
            Lede — type-lede. The paragraph under a section or page title: a touch larger, a touch
            looser, capped at 42rem.
          </p>
          <p className="prose-measure text-subtle-foreground">
            Body. Numerals are tabular where they sit in columns: 2,431 scholars across 180 cities.
          </p>
          <p className="text-sm text-muted-foreground">Small — supporting detail and captions.</p>
          <p className="type-overline">Overline — section eyebrow</p>
        </div>
      </Section>

      {/* ── Islamic primitives ─────────────────────────────────────────────── */}
      <Section
        overline="Identity"
        title="Islamic primitives"
        description="Geometry as structure, not decoration. Every pattern is aria-hidden and excluded from print."
        align="start"
        rule
      >
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {MOTIFS.map((motif) => (
            <div
              key={motif}
              className="relative h-40 overflow-hidden rounded-xl border border-border bg-surface text-primary"
            >
              <GeometricPattern motif={motif} scale={64} opacity={0.22} />
              <span className="absolute bottom-3 left-3 font-mono text-xs text-muted-foreground">
                {motif}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-12 grid gap-8 sm:grid-cols-3">
          {(['pointed', 'ogee', 'horseshoe'] as const).map((variant) => (
            <div key={variant} className="flex flex-col items-center gap-3">
              <Arch
                variant={variant}
                bordered
                className="grid h-52 w-40 place-items-center bg-primary-subtle text-primary"
              >
                <GeometricPattern motif="zellige" scale={48} opacity={0.14} />
                <CrescentMark className="relative size-10" />
              </Arch>
              <span className="font-mono text-xs text-muted-foreground">{variant}</span>
            </div>
          ))}
        </div>

        <div className="mt-12">
          <GoldRule diamond className="mb-10" />
          <ArabicQuote
            arabic="وَقُل رَّبِّ زِدْنِي عِلْمًا"
            translation="My Lord, increase me in knowledge."
            reference="Sūrah Ṭā Hā 20:114"
            size="lg"
          />
        </div>
      </Section>

      {/* ── Ornament ───────────────────────────────────────────────────────── */}
      <Section
        overline="Identity"
        title="Ornament"
        description="Alpha lives in a token, not in an opacity prop, so two ornament layers stack predictably. The tiers map to the three-zone rule: quiet behind display text, ink and strong only where nothing sits."
        align="start"
        rule="sweep"
      >
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {ORNAMENT_TONES.map((tone) => (
            <div
              key={tone}
              className="relative h-32 overflow-hidden rounded-xl border border-border bg-surface"
            >
              <GeometricPattern motif="rosette8" scale={56} tone={tone} strokeWidth={1.3} />
              <span className="absolute start-3 bottom-3 font-mono text-xs text-muted-foreground">
                {tone}
              </span>
            </div>
          ))}
        </div>

        {/* Fades. `vignette` is the one that matters — it removes the pattern
            under the copy rather than merely dimming it. */}
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {(['vignette', 'edges', 'radial'] as const).map((fade) => (
            <div
              key={fade}
              className="relative grid h-32 place-items-center overflow-hidden rounded-xl border border-border bg-surface"
            >
              <GeometricPattern motif="zellige" scale={52} tone="ink-strong" fade={fade} />
              <span className="relative font-mono text-xs text-muted-foreground">fade={fade}</span>
            </div>
          ))}
        </div>

        <div className="mt-12 grid gap-8 sm:grid-cols-3">
          {EDGE_MOTIFS.map((motif) => (
            <div
              key={motif}
              className="relative h-48 overflow-hidden rounded-xl border border-border bg-surface"
            >
              <EdgeBorder motif={motif} tone="ink-strong" position="absolute" />
              <span className="absolute inset-x-0 bottom-3 text-center font-mono text-xs text-muted-foreground">
                edge: {motif}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-12 grid gap-8 sm:grid-cols-2">
          <div className="relative h-56 overflow-hidden rounded-xl border border-border bg-surface">
            <CornerOrnament corner="start-top" size={92} tone="ink" />
            <CornerOrnament corner="end-top" size={92} tone="gold" />
            <CornerOrnament corner="start-bottom" size={92} tone="gold" />
            <CornerOrnament corner="end-bottom" size={92} tone="ink" />
            <span className="absolute inset-0 grid place-items-center font-mono text-xs text-muted-foreground">
              CornerOrnament ×4
            </span>
          </div>
          <div className="relative h-56 overflow-hidden rounded-xl border border-border bg-surface">
            <MihrabFrame
              variant="mihrab"
              fill="rosette12"
              fillScale={40}
              className="inset-y-4 start-0 end-0 mx-auto w-36"
            />
            <span className="absolute start-3 bottom-3 font-mono text-xs text-muted-foreground">
              MihrabFrame
            </span>
          </div>
        </div>

        <div className="mt-12">
          <CalligraphyMark tone="ink-strong" className="h-32 w-auto" />
          <p className="mt-2 font-mono text-xs text-muted-foreground">
            CalligraphyMark — نور, traced from Amiri. Outlines, not live text: at display size a
            text watermark would become the LCP element.
          </p>
        </div>

        <div className="mt-12">
          <SectionFrame variant="cartouche" className="px-10 py-6 text-center">
            <span className="type-h3">Cartouche</span>
          </SectionFrame>
          <div className="mt-6">
            <SectionFrame variant="frame" tone="ink" className="px-10 py-6 text-center">
              <span className="type-h3">Frame</span>
            </SectionFrame>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-6">
          <Muqarnas density="quiet" tone="primary" />
          <span className="font-mono text-xs text-muted-foreground">Muqarnas density=quiet</span>
          <Muqarnas density="bold" tone="primary" />
          <span className="font-mono text-xs text-muted-foreground">Muqarnas density=bold</span>
        </div>

        <div className="mt-12 flex flex-col gap-6">
          <OrnamentDivider />
          <OrnamentDivider glyph="rosette" size="sm" />
          <p className="font-mono text-xs text-muted-foreground">
            OrnamentDivider — the default break between sections (ADR-008). khatim / rosette, md /
            sm.
          </p>
        </div>

        <div className="mt-12 flex flex-col gap-6">
          <GeometricBand motif="strapwork" height="md" />
          <p className="font-mono text-xs text-muted-foreground">
            GeometricBand — full, md, tone=ink (default). At most one per page.
          </p>
          <GeometricBand motif="girih" height="xs" width="contained" />
          <p className="font-mono text-xs text-muted-foreground">GeometricBand — contained, xs</p>
        </div>

        <div className="mt-12">
          <SweepRule diamond className="max-w-64" />
          <p className="mt-2 font-mono text-xs text-muted-foreground">
            SweepRule — opens from the centre on scroll; renders a plain GoldRule under reduced
            motion.
          </p>
        </div>

        <div className="mt-12">
          <div className="h-40 w-32 text-primary">
            <DrawnPaths
              viewBox={ARCH_VIEWBOX}
              paths={[{ d: ARCH_PATHS.pointed }, { d: ARCH_PATHS.ogee, strokeOpacity: 0.5 }]}
            />
          </div>
          <p className="mt-2 font-mono text-xs text-muted-foreground">
            DrawnPaths — outlines draw themselves in on scroll.
          </p>
        </div>
      </Section>

      {/* ── Sanad badges ───────────────────────────────────────────────────── */}
      <Section
        overline="Trust"
        title="Sanad verification tiers"
        description="Each badge's tooltip states exactly what was checked and when. A vague endorsement would be dishonest."
        align="start"
        spacing="sm"
        rule
      >
        <div className="flex flex-wrap items-center gap-3">
          {(Object.keys(VERIFICATION_LEVELS) as VerificationLevel[]).map((level) => (
            <SanadBadge key={level} level={level} verifiedAt="2026-03-12" size="lg" />
          ))}
        </div>
      </Section>

      {/* ── Controls ───────────────────────────────────────────────────────── */}
      <Section overline="Components" title="Buttons & badges" align="start" spacing="sm" rule>
        <div className="flex flex-col gap-8">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Find a Hafiz</Button>
            <Button variant="secondary">Browse teachers</Button>
            <Button variant="outline">Learn more</Button>
            <Button variant="ghost">Cancel</Button>
            <Button variant="gold">
              Become a scholar <ArrowRight />
            </Button>
            <Button variant="destructive">Unlist profile</Button>
            <Button variant="link">Privacy policy</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm">Small</Button>
            <Button size="md">Medium</Button>
            <Button size="lg">Large</Button>
            <Button size="xl">Extra large</Button>
            <Button size="icon" aria-label="Save to bookmarks">
              <Star />
            </Button>
            <Button size="icon-sm" variant="outline" aria-label="Search">
              <Search />
            </Button>
            <Button disabled>Disabled</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="xl" shape="pill">
              Find scholars <ArrowRight data-icon="trailing" />
            </Button>
            <Button size="xl" shape="pill" variant="gold">
              Create your free profile <ArrowRight data-icon="trailing" />
            </Button>
            <Button size="xl" shape="pill" variant="outline">
              How verification works
            </Button>
          </div>
          <p className="max-w-prose text-sm text-muted-foreground">
            Filled buttons carry depth (a lit top edge plus a soft drop) and a sheen that sweeps
            across on hover; every button presses to 0.97. Mark a trailing icon with{' '}
            <code className="font-mono">data-icon=&quot;trailing&quot;</code> and it nudges toward
            where the button goes.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {SCHOLAR_TITLES.map((t) => (
              <Badge key={t.value} variant="primary" title={t.description}>
                {t.label}
              </Badge>
            ))}
            <Badge variant="gold">Featured</Badge>
            <Badge variant="success">Accepted</Badge>
            <Badge variant="warning">Awaiting reply</Badge>
            <Badge variant="danger">Declined</Badge>
            <Badge variant="outline">Online</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge size="sm" variant="primary">
              Small
            </Badge>
            <Badge size="md" variant="primary">
              Medium
            </Badge>
            <Badge size="lg" variant="primary">
              <ShieldCheck /> Large, with icon
            </Badge>
            <Badge dot variant="success">
              Listed
            </Badge>
            <Badge dot variant="warning">
              Under review
            </Badge>
            <Badge dot variant="neutral">
              Draft
            </Badge>
          </div>
          <div className="flex flex-col gap-3">
            <span className="text-sm font-medium">
              Chips — a chip goes somewhere; a badge states
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Chip asChild>
                <a href="#chips">Hafiz</a>
              </Chip>
              <Chip asChild>
                <a href="#chips">Tarawih Imam</a>
              </Chip>
              <Chip asChild variant="active">
                <a href="#chips" aria-current="true">
                  Qur’an teacher (online)
                </a>
              </Chip>
              <Chip asChild variant="quiet">
                <a href="#chips">Quiet chip</a>
              </Chip>
              <Chip size="sm">Small button chip</Chip>
            </div>
          </div>
        </div>
      </Section>

      {/* ── Cards ──────────────────────────────────────────────────────────── */}
      {/* ── Foundation v2 — lacquer, carved edges, zellige ───────────────────── */}
      <Section
        overline="Foundation v2"
        title="Lacquer, carved gold, zellige"
        description="Layered surfaces with a carved gold hairline, notched corners, a turquoise secondary and the signature divider."
        align="start"
        rule
      >
        <div className="grid gap-6 md:grid-cols-3">
          <Card variant="lacquer" interactive>
            <CardHeader>
              <CardEyebrow>Featured</CardEyebrow>
              <CardTitle>Lacquer</CardTitle>
              <CardDescription>
                Gold hairline, inner glow, <code className="font-mono">corners-gold</code> brackets.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex items-end justify-between pt-4">
              <Badge variant="gold">Sanad Verified</Badge>
              <span className="type-numeral text-4xl">12</span>
            </CardContent>
          </Card>
          <Card variant="zellige">
            <CardHeader>
              <CardEyebrow className="text-zellige">Secondary</CardEyebrow>
              <CardTitle>Zellige edge</CardTitle>
              <CardDescription>Turquoise glaze for secondary highlights only.</CardDescription>
            </CardHeader>
            <CardContent className="flex gap-2 pt-4">
              <Badge variant="zellige">Online</Badge>
              <Button size="sm" variant="hairline">
                Hairline
              </Button>
            </CardContent>
          </Card>
          <Card corners>
            <CardHeader>
              <CardTitle>Default + corners</CardTitle>
              <CardDescription>
                <code className="font-mono">corners</code> prop on any variant.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="rule-signature" aria-hidden="true" />
            </CardContent>
          </Card>
        </div>

        <div className="mt-10 flex flex-col items-center gap-8 text-center">
          <span className="type-overline-flanked">Flanked overline</span>
          <Bismillah size="lg" translation />
          <p lang="ar" dir="rtl" className="type-arabic-display">
            رَبِّ زِدْنِي عِلْمًا
          </p>
          <SignatureDivider size="lg" />
          <OrnamentDivider />
        </div>

        <div className="relative mt-10 h-40 overflow-hidden rounded-xl border border-border">
          <div data-decorative className="ornament-lattice absolute inset-0" />
          <GeometricPattern
            motif="star-lattice"
            scale={72}
            tone="gold"
            strokeWidth={1.2}
            fade="edges"
          />
        </div>
      </Section>

      <Section overline="Components" title="Cards & elevation" align="start" rule>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <Card interactive>
            <CardHeader>
              <CardTitle>Default, gold lift</CardTitle>
              <CardDescription>
                <code className="font-mono">interactive</code> — rises 4px, gold edge and glow.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <MapPin className="size-4" /> Lucknow, Uttar Pradesh
              </div>
            </CardContent>
          </Card>

          <Card variant="raised">
            <CardHeader>
              <CardTitle>Raised</CardTitle>
              <CardDescription>For content that floats above the page.</CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <SanadBadge level="document_verified" verifiedAt="2026-03-12" />
            </CardContent>
          </Card>

          <Card variant="arch" className="min-h-72 overflow-hidden bg-primary-subtle">
            <GeometricPattern motif="rosette8" scale={56} opacity={0.07} />
            <CardContent className="relative flex flex-col items-center gap-2 pt-16 text-center">
              <CardTitle>Arch</CardTitle>
              <CardDescription>Featured scholars and empty states.</CardDescription>
            </CardContent>
          </Card>

          <div className="bg-dawn relative grid place-items-center rounded-xl p-6">
            <GeometricPattern motif="girih" scale={56} opacity={0.06} />
            <Card variant="glass" className="relative w-full">
              <CardHeader>
                <CardTitle>Glass</CardTitle>
                <CardDescription>Header and filter bars only.</CardDescription>
              </CardHeader>
              <CardContent className="pt-4 text-sm">Never on a content card.</CardContent>
            </Card>
          </div>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <Card variant="elevated" interactive="subtle">
            <CardHeader>
              <CardIcon>
                <Search />
              </CardIcon>
              <CardEyebrow className="mt-3">Step 1</CardEyebrow>
              <CardTitle>Elevated, subtle lift</CardTitle>
              <CardDescription>
                <code className="font-mono">interactive=&quot;subtle&quot;</code> — for dense grids.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4" />
          </Card>

          <Card frame="hover">
            <CardHeader>
              <CardIcon>
                <BookOpen />
              </CardIcon>
              <CardEyebrow className="mt-3">Step 2</CardEyebrow>
              <CardTitle>Gold edge on hover</CardTitle>
              <CardDescription>
                <code className="font-mono">frame=&quot;hover&quot;</code> — a border-colour, never
                a shadow.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4" />
          </Card>

          <Card variant="tint">
            <CardHeader>
              <CardEyebrow>Callout</CardEyebrow>
              <CardTitle>Tint</CardTitle>
              <CardDescription>
                Belongs to its section rather than floating above it.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <Badge variant="primary">Online</Badge>
            </CardContent>
          </Card>

          <Card variant="lacquer" notch>
            <CardHeader>
              <CardEyebrow>Featured</CardEyebrow>
              <CardTitle>Lacquer, corners, notch</CardTitle>
              <CardDescription>
                <code className="font-mono">variant=&quot;lacquer&quot; notch</code> — gold corner
                brackets and a keystone tab.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <SanadBadge level="institution_endorsed" />
            </CardContent>
          </Card>

          <Card variant="zellige">
            <CardHeader>
              <CardEyebrow>Secondary</CardEyebrow>
              <CardTitle>Zellige edge</CardTitle>
              <CardDescription>
                A turquoise glaze, for the occasional secondary highlight.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <Badge variant="zellige">Glazed</Badge>
            </CardContent>
          </Card>

          <Card variant="ink">
            <CardHeader>
              <CardEyebrow>Statement</CardEyebrow>
              <CardTitle>Ink</CardTitle>
              <CardDescription>One per view. Tokens remap inside it.</CardDescription>
            </CardHeader>
            <CardContent className="flex gap-2 pt-4">
              <Button size="sm" variant="gold">
                Gold
              </Button>
              <Button size="sm" variant="outline">
                Outline
              </Button>
            </CardContent>
          </Card>
        </div>
      </Section>

      {/* ── Motion ─────────────────────────────────────────────────────────── */}
      <Section
        overline="Motion"
        title="Reveal, stagger, counters"
        description="Every animation flows through these primitives, so prefers-reduced-motion is honoured by construction."
        align="start"
        rule
      >
        <div className="grid gap-8 rounded-xl border border-border bg-surface p-8 sm:grid-cols-4">
          {[
            { label: 'Verified scholars', to: 2431 },
            { label: 'Cities', to: 180 },
            { label: 'Services', to: 12 },
            { label: 'Average rating', to: 4.8, decimals: 1, suffix: '★' },
          ].map((s) => (
            <div key={s.label} className="flex flex-col items-center gap-1 text-center">
              <CountUp
                to={s.to}
                decimals={s.decimals ?? 0}
                suffix={s.suffix ?? ''}
                className="font-display text-4xl text-primary"
              />
              <span className="text-sm text-muted-foreground">{s.label}</span>
            </div>
          ))}
        </div>

        <Stagger className="mt-8 grid gap-4 sm:grid-cols-3">
          {['Search & filter', 'Send an enquiry', 'Confirm & begin'].map((step, i) => (
            <Card key={step}>
              <CardContent className="flex items-center gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-subtle font-display text-lg text-primary-subtle-foreground">
                  {i + 1}
                </span>
                <span className="font-medium">{step}</span>
              </CardContent>
            </Card>
          ))}
        </Stagger>

        <Reveal className="mt-8" variant="scale">
          <Card variant="raised">
            <CardContent className="text-center">
              <p className="text-sm text-muted-foreground">
                This card entered with <code className="font-mono">variant=&quot;scale&quot;</code>.
              </p>
            </CardContent>
          </Card>
        </Reveal>

        <div className="mt-12 grid gap-8 lg:grid-cols-2">
          <div className="flex flex-col gap-4">
            <h3 className="text-sm font-semibold">Entrance — &lt;Enter&gt; (CSS, server-safe)</h3>
            <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-6">
              <Enter step={0}>
                <span className="type-overline">step 0 — overline</span>
              </Enter>
              <Enter lcp step={1} as="p" className="type-h2">
                step 1 — headline, transform only
              </Enter>
              <Enter step={2} as="p" className="text-sm text-muted-foreground">
                step 2 — lede, fade and rise, 80ms later
              </Enter>
            </div>
          </div>
          <div className="flex flex-col gap-4">
            <h3 className="text-sm font-semibold">Links — link-underline</h3>
            <div className="flex flex-wrap items-center gap-6 rounded-xl border border-border bg-surface p-6">
              <a
                href="#motion"
                className="link-underline text-sm font-medium text-subtle-foreground hover:text-foreground"
              >
                Find scholars
              </a>
              <a
                href="#motion"
                className="link-underline text-sm font-medium text-subtle-foreground hover:text-foreground"
              >
                How it works
              </a>
              <a
                href="#motion"
                aria-current="page"
                className="link-underline text-sm font-medium text-foreground"
              >
                Current page
              </a>
            </div>
          </div>
        </div>

        <h3 className="mt-12 mb-4 text-sm font-semibold">
          Scroll reveal — reveal-on-scroll (CSS scroll-driven; no JS, nothing hidden before
          hydration)
        </h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {['Verified', 'Reviewed', 'Booked', 'Taught'].map((label) => (
            <Card key={label} interactive="subtle" className="reveal-on-scroll">
              <CardContent className="flex items-center gap-3">
                <CardIcon>
                  <ShieldCheck />
                </CardIcon>
                <span className="font-medium">{label}</span>
              </CardContent>
            </Card>
          ))}
        </div>

        <h3 className="mt-12 mb-4 text-sm font-semibold">
          Stagger with itemClassName=&quot;h-full&quot; and variant=&quot;scale&quot;
        </h3>
        <Stagger
          as="ul"
          itemAs="li"
          variant="scale"
          itemClassName="h-full"
          className="grid gap-4 sm:grid-cols-3"
        >
          {[
            'Short',
            'A card with a good deal more text in it, to show equal heights',
            'Medium length',
          ].map((text) => (
            <Card key={text} className="h-full">
              <CardContent className="text-sm">{text}</CardContent>
            </Card>
          ))}
        </Stagger>
      </Section>

      {/* ── Skeletons ──────────────────────────────────────────────────────── */}
      <Section
        overline="Feedback"
        title="Loading skeletons"
        description="Geometry-matched to the real card: same radii, same avatar size, same line counts. Nothing shifts when content arrives."
        align="start"
        spacing="sm"
        rule
      >
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Card key={i}>
              <CardContent className="flex flex-col gap-4">
                <div className="flex items-center gap-4">
                  <Skeleton className="size-16 shrink-0 arch-pointed" />
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <Skeleton className="h-4 w-3/5" />
                    <Skeleton className="h-3 w-2/5" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Skeleton className="h-5 w-16 rounded-full" />
                  <Skeleton className="h-5 w-14 rounded-full" />
                </div>
                <SkeletonText lines={2} />
                <Skeleton className="h-11 w-full rounded-lg" />
              </CardContent>
            </Card>
          ))}
        </div>
      </Section>

      <Section
        overline="Components"
        title="Fields"
        description="48px tall, soft border that warms toward primary on hover, and the measured focus ring. Invalid is the border and the message — never colour alone."
        align="start"
        spacing="sm"
        rule
      >
        <div className="grid gap-6 md:grid-cols-2">
          <FieldGroup>
            <Label htmlFor="ks-name">Full name</Label>
            <Input id="ks-name" placeholder="Hafiz Bilal Ahmed" aria-describedby="ks-name-hint" />
            <FieldHint id="ks-name-hint">As it appears on your certificates.</FieldHint>
          </FieldGroup>
          <FieldGroup>
            <Label htmlFor="ks-city">City</Label>
            <Select id="ks-city" defaultValue="">
              <option value="" disabled>
                Choose a city
              </option>
              <option>Lucknow</option>
              <option>Hyderabad</option>
            </Select>
          </FieldGroup>
          <FieldGroup>
            <Label htmlFor="ks-phone">Phone</Label>
            <Input
              id="ks-phone"
              defaultValue="98765"
              aria-invalid="true"
              aria-describedby="ks-phone-error"
            />
            <FieldError id="ks-phone-error">Enter a 10-digit mobile number.</FieldError>
          </FieldGroup>
          <FieldGroup>
            <Label htmlFor="ks-msg">Message</Label>
            <Textarea id="ks-msg" placeholder="Tell the scholar what you need…" />
          </FieldGroup>
        </div>
      </Section>

      <Section
        overline="Components"
        title="Choices & feedback"
        description="Tick-boxes and radios as pressable cards, the compact chip variant, and the toast layer. Selection is shown by a ring and a filled tick as well as by colour — WCAG 1.4.1 does not accept hue alone, and neither does anyone choosing a teacher on a sunlit phone."
        align="start"
        spacing="sm"
        rule
      >
        <ChoiceDemo />
      </Section>

      {/* ── Layout — the real shells, at full width ─────────────────────────── */}
      <Section
        overline="Layout"
        title="Section tones"
        description="The same Section, four grounds. Alternate default with tint or sunken; keep ink for the one or two moments a page should change register."
        align="start"
        rule="ornament"
      >
        <p className="text-sm text-muted-foreground">
          tone=&quot;default&quot;, rule=&quot;ornament&quot;
        </p>
      </Section>
      <Section
        tone="tint"
        overline="Featured scholars"
        title="Verified, and ready to hear from you"
        description='tone="tint" with an action slot. The heading rises in as it scrolls into view.'
        align="start"
        action={
          <Button variant="outline" size="sm">
            View all scholars <ArrowRight data-icon="trailing" />
          </Button>
        }
      >
        <div className="grid gap-6 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Card key={i} interactive="subtle">
              <CardContent className="text-sm text-muted-foreground">Card on tint</CardContent>
            </Card>
          ))}
        </div>
      </Section>
      <Section
        tone="ink"
        overline="For scholars"
        title={
          <>
            Are you a Hafiz, Qari, <span className="text-gradient-gold">Alim or Mufti?</span>
          </>
        }
        description='tone="ink" — the deep-emerald band: footer and at most one CTA panel per page. text-gradient-gold is for ink only.'
        spacing="lg"
      >
        <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button size="xl" shape="pill" variant="gold">
            Create your free profile <ArrowRight data-icon="trailing" />
          </Button>
          <Button size="xl" shape="pill" variant="outline">
            How verification works
          </Button>
        </div>
      </Section>

      <Section overline="Design v3" title="Tile band & photo frames" align="start" spacing="sm" rule>
        <div className="flex flex-col gap-8">
          <TileBand />
          <TileBand height={16} />
          <div className="grid items-start gap-8 sm:grid-cols-2">
            <ArchPhoto
              src="/images/madinah-nabawi.jpg"
              alt="Masjid An-Nabawi in Madinah"
              className="mx-auto max-w-sm"
            />
            <PhotoCard
              alt="The Kaaba in Makkah during Hajj"
              arabic="مكة المكرمة"
              english="Makkah al-Mukarramah"
            />
          </div>
        </div>
      </Section>

      <PageHeader
        tone="light"
        overline="PageHeader"
        title='tone="light" — the quiet arrival'
        description="The dawn wash, for pages that should arrive quietly. Same structure and entrance as the ink default."
      />

      <Container className="py-12">
        <DashboardHeader
          overline="Teacher"
          title="DashboardHeader"
          description="Left-aligned, an optional eyebrow, actions on the same line."
        >
          <Button size="sm" variant="outline">
            Secondary
          </Button>
          <Button size="sm">Primary</Button>
        </DashboardHeader>
        <SectionHeading
          className="mt-12"
          align="start"
          titleSize="compact"
          overline="SectionHeading"
          title="The heading without the band"
          description="For a panel inside a grid, or a two-column section with the heading on one side."
        />
      </Container>
    </main>
  );
}
