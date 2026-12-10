import Link from 'next/link';
import type { ReactNode } from 'react';

import { siteConfig } from '@/config/site';
import { cn } from '@/lib/utils/cn';
import { CrescentMark } from '@/shared/islamic/crescent-mark';
import { TileBand } from '@/shared/islamic/tile-band';
import { Container } from '@/shared/layout/container';
import { Enter } from '@/shared/motion/enter';

/**
 * The arrival shell: `/onboarding/role` and the seeker's two screens.
 *
 * Deliberately the same furniture as the sign-in page — dawn wash, wordmark, a
 * single raised card — so login → role → about you reads as one continuous
 * arrival rather than three unrelated forms. No site header: this is a funnel,
 * and a nav bar here is an invitation to leave it.
 *
 * The pattern is Zone 1 (ADR-007). The card is an opaque `bg-surface`, so no
 * form field ever sits on it, and the vignette clears the middle so the card's
 * edge stays crisp against the ground.
 */
export function ArrivalShell({
  children,
  width = 'md',
  aside,
}: {
  children: ReactNode;
  /** `md` for a single decision, `lg` for a form with paired fields. */
  width?: 'md' | 'lg';
  /** Rendered between the wordmark and the card — a stepper, for instance. */
  aside?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-background">
      <TileBand />
      <Container className="relative flex flex-1 flex-col items-center justify-center gap-7 py-10 sm:py-14">
        {/* A landmark, not a bare div: without one the wordmark sits outside
            every region and a screen-reader user navigating by region cannot
            reach it (axe `region`). */}
        <header className="flex w-full flex-col items-center gap-7">
          <Enter>
            <Link
              href="/"
              className="flex items-center gap-2.5 rounded-md text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--focus-ring)]"
            >
              <CrescentMark className="size-9" />
              <span className="font-display text-3xl tracking-tight">{siteConfig.name}</span>
            </Link>
          </Enter>
          {aside && (
            <Enter step={1} className="w-full">
              {aside}
            </Enter>
          )}
        </header>

        <Enter
          as="main"
          id="main"
          lcp
          step={2}
          className={cn(
            'w-full rounded-xl border border-border bg-surface p-6 shadow-xl sm:p-10',
            width === 'md' ? 'max-w-2xl' : 'max-w-3xl',
          )}
        >
          {children}
        </Enter>
      </Container>
    </div>
  );
}
