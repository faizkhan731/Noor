import Link from 'next/link';
import { ArrowRight, BadgeCheck, LockKeyhole, MessageSquareQuote } from 'lucide-react';

import { ArabicQuote } from '@/shared/islamic/arabic-quote';
import { CalligraphyMark } from '@/shared/islamic/calligraphy-mark';
import { CornerOrnaments } from '@/shared/islamic/corner-ornament';
import { GeometricPattern } from '@/shared/islamic/geometric-pattern';
import { MihrabFrame } from '@/shared/islamic/mihrab-frame';
import { Container } from '@/shared/layout/container';
import { Enter } from '@/shared/motion/enter';
import { FloatingGlyphs } from '@/shared/motion/floating-glyphs';
import { Parallax } from '@/shared/motion/parallax';
import { Button } from '@/shared/ui/button';
import { HeroSearch } from './hero-search';

const ASSURANCES = [
  { icon: BadgeCheck, label: 'Credentials checked by hand' },
  { icon: MessageSquareQuote, label: 'Reviews only from real bookings' },
  { icon: LockKeyhole, label: 'Contact details private until both agree' },
];

/**
 * The home hero, on the ink surface (ADR-008).
 *
 * `surface-ink` remaps every semantic token inside it, so the search field,
 * the chips and the buttons below need no variant of their own — and nothing
 * here may reach for `text-white`.
 *
 * Entrances are `<Enter>`: CSS, server-safe, running from first paint with no
 * hydration dependency. The headline is `lcp` — it moves but never fades, so it
 * is painted on the first frame and Largest Contentful Paint is not deferred.
 *
 * The ornament follows the three-zone rule. The tile plane is the quiet tier
 * and vignetted to nothing under the copy (Zone 2); the niche outline and the
 * corner spandrels are line-work in the margins (Zone 1). Every decorative layer
 * is a *sibling* of the Container, never an ancestor: <Parallax> transforms what
 * it wraps, and a transformed ancestor would promote the headline into its own
 * compositing layer. No muqarnas: the page's one full-width band lives further
 * down, where the page changes register.
 *
 * The bottom padding is deliberately deep — the statistics panel that follows
 * rises over the hero's lower edge.
 */
export function Hero() {
  return (
    <section className="grain relative overflow-hidden border-b border-[var(--ornament-gold-line)] surface-ink">
      <Parallax depth={0.14} className="pointer-events-none absolute inset-0">
        <GeometricPattern
          motif="rosette8"
          scale={132}
          tone="ink-quiet"
          strokeWidth={1.3}
          fade="vignette"
        />
        <FloatingGlyphs className="hidden md:block" />
      </Parallax>

      {/* The niche, height-capped on a phone so the silhouette keeps its ~5:7
          proportion instead of stretching into a needle over a tall stack. */}
      <MihrabFrame
        variant="ogee"
        className="inset-x-0 top-0 mx-auto h-[30rem] w-[min(21rem,88%)] sm:h-[34rem] sm:w-[min(28rem,80%)] md:bottom-0 md:h-auto md:w-[min(50rem,76%)]"
      />

      {/* نور standing in the niche as ground, `lg` only — below that the arch is
          the whole composition. Outlines, not live text, so it can never become
          the LCP element itself. */}
      <CalligraphyMark
        tone="ink-quiet"
        className="absolute inset-x-0 top-[14%] mx-auto hidden h-[22rem] w-auto lg:block"
      />

      <CornerOrnaments size={128} tone="ink" className="hidden sm:block" />

      <Container className="relative flex flex-col items-center gap-7 pt-14 pb-36 text-center sm:gap-8 sm:pt-20 sm:pb-44 lg:pt-24">
        <Enter step={0}>
          <ArabicQuote
            arabic="وَقُل رَّبِّ زِدْنِي عِلْمًا"
            translation="My Lord, increase me in knowledge."
            reference="Sūrah Ṭā Hā 20:114"
            size="sm"
          />
        </Enter>

        <Enter lcp step={1} as="h1" className="max-w-[18ch] type-display-xl">
          Find a <span className="text-gradient-gold">trusted</span> Hafiz, Imam or Islamic teacher
        </Enter>

        <Enter step={2} as="p" className="type-lede max-w-2xl text-subtle-foreground">
          Every certificate is checked by a person. Every review comes from a real engagement. And
          nobody sees your number until you say so.
        </Enter>

        <Enter step={3} className="flex w-full justify-center">
          <HeroSearch />
        </Enter>

        {/*
          Three doors, in the order people arrive at them. Gold is on "Create
          account" and nowhere else in this view — it is punctuation, and a second
          gold surface would make it decoration. The search submit above is the
          primary; these two are outline so it stays primary.
        */}
        <Enter
          step={4}
          className="flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-center"
        >
          <Button asChild size="xl" shape="pill" variant="gold">
            <Link href="/join">
              Create account <ArrowRight data-icon="trailing" aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild size="xl" shape="pill" variant="outline">
            <Link href="/scholars">Find a teacher</Link>
          </Button>
          <Button asChild size="xl" shape="pill" variant="outline">
            <Link href="/scholars?service=imamat">Hire an Imam</Link>
          </Button>
        </Enter>

        <Enter step={5} as="ul" className="mt-2 flex flex-wrap justify-center gap-x-7 gap-y-3">
          {ASSURANCES.map((a) => (
            <li key={a.label} className="flex items-center gap-2 text-sm text-subtle-foreground">
              <a.icon className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
              {a.label}
            </li>
          ))}
        </Enter>
      </Container>
    </section>
  );
}
