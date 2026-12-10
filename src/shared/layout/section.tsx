import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';
import { CornerOrnaments } from '@/shared/islamic/corner-ornament';
import { GoldRule } from '@/shared/islamic/gold-rule';
import { OrnamentDivider } from '@/shared/islamic/ornament-divider';
import { SweepRule } from '@/shared/motion/sweep-rule';
import { Container } from './container';

type SectionProps = {
  children: ReactNode;
  /** Small gold eyebrow above the title. */
  overline?: string;
  title?: ReactNode;
  description?: ReactNode;
  /** Slot for a "View all →" link or similar, aligned with the title. */
  action?: ReactNode;
  align?: 'start' | 'center';
  width?: 'prose' | 'content' | 'default' | 'wide';
  /**
   * Vertical rhythm. `md` is the default band; `lg` for a section that opens a
   * new movement of the page; `sm` for a tight follow-on; `none` when the
   * caller owns the padding.
   */
  spacing?: 'none' | 'sm' | 'md' | 'lg';
  /**
   * The ground the section sits on. Alternate `default` with `tint` or
   * `sunken` to separate sections by surface instead of by a frieze. `ink` is
   * the deep-emerald band: every semantic token is remapped inside it, so any
   * primitive placed in it takes the right colours. At most one or two `ink`
   * sections per page — drama is a matter of contrast with what surrounds it.
   */
  tone?: 'default' | 'sunken' | 'tint' | 'ink';
  /**
   * Heading scale. `section` (default) is the premium scale; `compact` is the
   * old type-h2, for sections nested inside a page that already has a title.
   */
  titleSize?: 'section' | 'compact';
  /**
   * Gold hairline under the heading. `'sweep'` animates it open from the
   * centre; `'ornament'` is a centred khatim on a line.
   *
   * `'sweep'` is opt-in because <SweepRule> is a client component, and a
   * server component contributes its statically imported client children to
   * the bundle whether or not they render.
   */
  rule?: boolean | 'sweep' | 'ornament';
  /** Corner spandrels in the section's dead margins. */
  ornament?: 'none' | 'corners';
  /**
   * Rise the heading in as it scrolls into view. CSS-only (scroll-driven
   * animation), so the content is never hidden waiting for hydration, and
   * browsers without support simply show it. On by default.
   */
  reveal?: boolean;
  className?: string;
  headerClassName?: string;
  id?: string;
};

const SPACING = {
  none: '',
  sm: 'py-14 sm:py-20',
  md: 'py-20 sm:py-28 lg:py-32',
  lg: 'py-24 sm:py-32 lg:py-40',
} as const;

const TONE = {
  default: '',
  sunken: 'bg-surface-sunken [--ornament-seam:var(--surface-sunken)]',
  /* The mint wash #e4f1ea (ADR-013) — `--tint`; the old saturated green is gone. */
  tint: 'surface-tint',
  // Bounded by gold hairlines, the way an inscription band is. `overflow-hidden`
  // contains the grain and any ornament the caller adds; it is on the section,
  // never on a card, so no focus ring is clipped by it.
  ink: 'surface-ink grain overflow-hidden border-y border-[var(--ornament-gold-line)]',
} as const;

/**
 * The section shell every marketing and content surface uses, so vertical
 * rhythm and heading treatment are identical across the site rather than
 * re-decided per page.
 */
export function Section({
  children,
  overline,
  title,
  description,
  action,
  align = 'center',
  width = 'default',
  spacing = 'md',
  tone = 'default',
  titleSize = 'section',
  rule = false,
  ornament = 'none',
  reveal = true,
  className,
  headerClassName,
  id,
}: SectionProps) {
  const hasHeader = Boolean(overline ?? title ?? description);

  return (
    <section id={id} className={cn('relative', SPACING[spacing], TONE[tone], className)}>
      {ornament === 'corners' && (
        <CornerOrnaments size={88} tone="ink-quiet" className="hidden lg:block" />
      )}
      <Container width={width} className="relative">
        {hasHeader && (
          <SectionHeading
            overline={overline}
            title={title}
            description={description}
            action={action}
            align={align}
            titleSize={titleSize}
            rule={rule}
            reveal={reveal}
            className={cn('mb-12 sm:mb-16', headerClassName)}
          />
        )}
        {children}
      </Container>
    </section>
  );
}

/**
 * The eyebrow: gold overline text between two short gold leaders (one, when
 * the heading is start-aligned). Decorative leaders, real text.
 */
export function Eyebrow({
  children,
  align = 'center',
  className,
}: {
  children: ReactNode;
  align?: 'start' | 'center';
  className?: string;
}) {
  const leader = (
    <span
      aria-hidden="true"
      data-decorative
      className="h-px w-6 shrink-0 bg-[var(--ornament-gold-line)] sm:w-8"
    />
  );

  return (
    <span className={cn('inline-flex items-center gap-3 type-overline', className)}>
      {leader}
      {children}
      {align === 'center' && leader}
    </span>
  );
}

type SectionHeadingProps = Pick<
  SectionProps,
  | 'overline'
  | 'title'
  | 'description'
  | 'action'
  | 'align'
  | 'titleSize'
  | 'rule'
  | 'reveal'
  | 'className'
> & {
  /** The heading level. `h2` inside a page; `h1` only when this is the page title. */
  as?: 'h1' | 'h2';
};

/**
 * Eyebrow + heading + lede + optional action — the header of a `Section`,
 * exported for the places that need the same treatment without the band
 * (a panel inside a grid, a two-column section with the heading on one side).
 */
export function SectionHeading({
  overline,
  title,
  description,
  action,
  align = 'center',
  titleSize = 'section',
  rule = false,
  reveal = true,
  as: Heading = 'h2',
  className,
}: SectionHeadingProps) {
  const centered = align === 'center';

  return (
    <div
      className={cn(
        'flex flex-col gap-4',
        centered ? 'items-center text-center' : 'items-start text-start',
        action && !centered && 'sm:flex-row sm:items-end sm:justify-between sm:gap-8',
        reveal && 'reveal-on-scroll',
        className,
      )}
    >
      <div className={cn('flex flex-col gap-4', centered && 'items-center')}>
        {overline && <Eyebrow align={align}>{overline}</Eyebrow>}
        {title && (
          <Heading
            className={cn(
              titleSize === 'section' ? 'max-w-[22ch] type-section' : 'max-w-[24ch] type-h2',
            )}
          >
            {title}
          </Heading>
        )}
        {description && <p className="type-lede text-subtle-foreground">{description}</p>}
        {rule === 'sweep' ? (
          <SweepRule className="mt-1 max-w-40" diamond />
        ) : rule === 'ornament' ? (
          <OrnamentDivider size="sm" className={cn('mt-1', !centered && 'mx-0')} />
        ) : (
          rule && <GoldRule className="mt-1 max-w-40" diamond />
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
