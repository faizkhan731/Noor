import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';
import { Container } from '@/shared/layout/container';

/**
 * Small layout pieces shared by the restyled marketing pages (ADR-013): a band
 * with the design's vertical rhythm, the display heading, and the white
 * radius-18 card. Server components, no state.
 */
export function Band({
  children,
  tone = 'default',
  id,
  className,
  width = 'default',
}: {
  children: ReactNode;
  tone?: 'default' | 'tint' | 'sunken';
  id?: string;
  className?: string;
  width?: 'prose' | 'content' | 'default';
}) {
  return (
    <section
      id={id}
      className={cn(
        'scroll-mt-24 py-14 sm:py-20',
        tone === 'tint' && 'border-y border-border bg-tint',
        tone === 'sunken' && 'bg-surface-sunken',
        className,
      )}
    >
      <Container width={width}>{children}</Container>
    </section>
  );
}

export function H2({
  children,
  className,
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <h2
      id={id}
      className={cn(
        'font-display text-[30px] leading-[1.1] font-medium tracking-[-0.015em] text-balance text-heading sm:text-[44px]',
        className,
      )}
    >
      {children}
    </h2>
  );
}

/** An Arabic accent word in Amiri gold, decorative beside an English title. */
export function ArabicAccent({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      lang="ar"
      dir="rtl"
      aria-hidden="true"
      className={cn('self-start font-arabic text-4xl leading-none text-accent-text sm:text-5xl', className)}
    >
      {children}
    </span>
  );
}

export function WhiteCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-[18px] border border-border bg-surface p-7 sm:p-8', className)}>
      {children}
    </div>
  );
}

/** Body copy at the design's 18px. */
export function Lede({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn('max-w-[40rem] text-lg leading-[1.6] text-subtle-foreground', className)}>
      {children}
    </p>
  );
}
