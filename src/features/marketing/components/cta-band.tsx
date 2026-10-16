import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';

import { CornerOrnaments } from '@/shared/islamic/corner-ornament';
import { GeometricPattern } from '@/shared/islamic/geometric-pattern';
import { MihrabFrame } from '@/shared/islamic/mihrab-frame';
import { OrnamentDivider } from '@/shared/islamic/ornament-divider';
import { Container } from '@/shared/layout/container';
import { Eyebrow } from '@/shared/layout/section';
import { Button } from '@/shared/ui/button';
import { isHashHref } from '@/config/nav';

type CtaBandProps = {
  overline?: string;
  title?: ReactNode;
  description?: ReactNode;
  primary?: { label: string; href: string };
  secondary?: { label: string; href: string };
};

/**
 * The closing call to action, as an ink panel (ADR-008).
 *
 * A contained panel rather than a full-bleed band, deliberately: it sits
 * directly above the footer, which is itself ink, and two full-width ink bands
 * touching read as one undifferentiated block. Inset with a gold edge and a
 * margin of page ground around it, it reads as an object — the last thing on
 * the page, not more footer.
 *
 * `surface-ink` remaps every token inside, so the buttons, eyebrow and lede
 * take the right colours as written. Gold is on the primary action only — the
 * one gold surface in the view — and the display word uses `text-gradient-gold`,
 * which is held to AA on ink and must never be used on ivory.
 *
 * Ornament: the tile plane is the quiet tier, vignetted to nothing under the
 * copy (Zone 2); the two niches and the spandrels sit in margins nothing reads
 * off (Zone 1). `overflow-hidden` is on the panel, which is not a `Card`, and
 * the actions sit well inside its padding, so no focus ring is clipped.
 */
export function CtaBand({
  overline = 'For scholars',
  title = (
    <>
      Are you a Hafiz, Qari, <span className="text-gradient-gold">Alim or Mufti?</span>
    </>
  ),
  description = 'Build a profile in about fifteen minutes, get your certificates verified, and be found by the families and masjids who are already looking for you. Free, and no commission on what you earn.',
  primary = { label: 'Create your free profile', href: '/become-a-scholar' },
  secondary = { label: 'How verification works', href: '/about#sanad' },
}: CtaBandProps) {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <div className="grain relative overflow-hidden rounded-3xl border border-[var(--ornament-gold-line)] surface-ink shadow-2xl">
          <GeometricPattern
            motif="girih"
            scale={112}
            tone="ink-quiet"
            strokeWidth={1.3}
            fade="vignette"
          />
          <MihrabFrame
            variant="mihrab"
            className="start-[3%] bottom-0 hidden h-[70%] max-h-72 w-auto xl:block xl:aspect-[5/7]"
          />
          <MihrabFrame
            variant="mihrab"
            className="end-[3%] bottom-0 hidden h-[70%] max-h-72 w-auto xl:block xl:aspect-[5/7]"
          />
          <CornerOrnaments size={88} tone="ink" className="hidden sm:block" />

          <div className="relative flex reveal-on-scroll flex-col items-center gap-6 px-6 py-16 text-center sm:px-12 sm:py-20 lg:py-24">
            <Eyebrow>{overline}</Eyebrow>
            <h2 className="max-w-[18ch] type-display-lg">{title}</h2>
            <p className="type-lede max-w-2xl text-subtle-foreground">{description}</p>
            <OrnamentDivider size="sm" />
            <div className="flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-center">
              <Button asChild size="xl" shape="pill" variant="gold">
                <Link href={primary.href}>
                  {primary.label} <ArrowRight data-icon="trailing" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild size="xl" shape="pill" variant="outline">
                {/* A fragment destination is a plain <a> — see `isHashHref`. */}
                {isHashHref(secondary.href) ? (
                  <a href={secondary.href}>{secondary.label}</a>
                ) : (
                  <Link href={secondary.href}>{secondary.label}</Link>
                )}
              </Button>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
