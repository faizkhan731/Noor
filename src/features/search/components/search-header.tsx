import type { ReactNode } from 'react';
import { Lock, MapPin, ShieldCheck } from 'lucide-react';

import { GeometricPattern } from '@/shared/islamic/geometric-pattern';
import { MihrabFrame } from '@/shared/islamic/mihrab-frame';
import { Container } from '@/shared/layout/container';
import { Eyebrow } from '@/shared/layout/section';
import { Enter } from '@/shared/motion/enter';

/**
 * Three promises the directory actually keeps — each is enforced somewhere
 * other than this copy (the verification queue, PRD TS-1's contact gate, the
 * `teaches_online` filter), so none of them is marketing.
 */
const PROMISES = [
  { icon: ShieldCheck, label: 'Certificates checked by a person' },
  { icon: Lock, label: 'Contact details private until a scholar accepts' },
  { icon: MapPin, label: 'In your city, or online' },
] as const;

/**
 * The /scholars banner: the search, on ink.
 *
 * Deliberately shorter than `PageHeader`. On a directory the header is a tool,
 * not a statement — at PageHeader's height the first row of results sat below
 * the fold on a laptop, which is the one thing a browse page must not do. It
 * keeps PageHeader's grammar (ink, vignetted geometry, the two niches at `xl:`,
 * the entrance sequence) so the two read as one family.
 *
 * Replaces the strapwork band that sat under the old dawn hero (ADR-008: one
 * full-bleed band per page at most, and a directory has no register change to
 * spend it on). The ink's gold hairline is the separator now.
 *
 * Server component: the search form is passed in as `children`, because it
 * belongs to another slice and a feature may not import a sibling.
 */
export function SearchHeader({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="grain relative overflow-hidden border-b border-[var(--ornament-gold-line)] surface-ink">
      {/* Zone 2: quiet tier, and vignetted to nothing under the headline. */}
      <GeometricPattern
        motif="rosette8"
        scale={120}
        tone="ink-quiet"
        strokeWidth={1.3}
        fade="vignette"
      />
      {/* Zone 1: niches in the dead margins, `xl:` only — below 1280px the
          search form reaches the edges and the arches would stand behind it. */}
      <MihrabFrame
        variant="mihrab"
        className="start-[5%] bottom-0 hidden h-[80%] max-h-72 w-auto xl:block xl:aspect-[5/7]"
      />
      <MihrabFrame
        variant="mihrab"
        className="end-[5%] bottom-0 hidden h-[80%] max-h-72 w-auto xl:block xl:aspect-[5/7]"
      />

      <Container className="relative flex flex-col items-center gap-4 py-10 text-center sm:gap-5 sm:py-20">
        <Enter step={0}>
          <Eyebrow>The directory</Eyebrow>
        </Enter>
        <Enter lcp step={1} as="h1" className="max-w-[20ch] type-display-lg">
          {title}
        </Enter>
        <Enter
          step={2}
          as="p"
          className="type-lede max-w-2xl text-subtle-foreground max-sm:sr-only"
        >
          Hafiz, Qari, Alim, Mufti and Imam — every profile states exactly what Noor has checked,
          and when.
        </Enter>
        <Enter step={3} className="mt-3 flex w-full justify-center">
          {children}
        </Enter>
        <Enter
          step={4}
          as="ul"
          className="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-2 max-sm:sr-only"
        >
          {PROMISES.map((p) => (
            <li key={p.label} className="flex items-center gap-2 text-sm text-subtle-foreground">
              <p.icon className="size-4 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
              {p.label}
            </li>
          ))}
        </Enter>
      </Container>
    </header>
  );
}
