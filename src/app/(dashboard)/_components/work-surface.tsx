import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';

import { cn } from '@/lib/utils/cn';
import { Arch } from '@/shared/islamic/arch';
import { CountUp } from '@/shared/motion/count-up';
import { Enter } from '@/shared/motion/enter';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { Chip } from '@/shared/ui/badge';
import { DocumentLink } from '@/shared/navigation/document-link';
import { Skeleton } from '@/shared/ui/skeleton';

/*
 * The work-surface kit for the signed-in console: empty states, list rows,
 * filter tabs, stat tiles and their skeletons.
 *
 * Lives in a private folder of the `(dashboard)` route group because it is
 * composed only by the dashboard and admin pages, and the redesign was scoped
 * away from `src/shared/`. Every piece here is a composition of shared
 * primitives with no new colour, motion or token — so promoting it to
 * `src/shared/ui/` later is a move, not a rewrite.
 *
 * Dashboards are work surfaces: Zone 3 throughout. No ornament sits behind any
 * of this. The only Islamic geometry is the arch silhouette of an empty state's
 * icon tile, which *is* the content there rather than a layer behind it.
 *
 * All of it is server-safe. Motion is the CSS `Enter` cascade (no hydration
 * dependency, honours reduced motion in the utility itself) except `StatTile`,
 * whose number is a `CountUp` leaf.
 */

/**
 * Two letters for an avatar: the first and last word that start with a letter,
 * so "Aisha Rahman (admin)" is "AR", not "A(". Decorative — the name is always
 * beside it.
 */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter((w) => /^\p{L}/u.test(w));
  if (words.length === 0) return '?';
  const first = words[0]![0]!;
  const last = words.length > 1 ? words[words.length - 1]![0]! : '';
  return (first + last).toUpperCase();
}

/* ─── Empty state ─────────────────────────────────────────────────────────── */

const EMPTY_TONE = {
  primary: 'bg-tint text-primary',
  success: 'bg-[var(--color-success)]/12 text-[var(--success-text)]',
  neutral: 'bg-surface-sunken text-muted-foreground',
} as const;

/**
 * The one empty state. It replaces fifteen hand-copied variants of the same
 * card that had drifted in padding, icon size and whether they offered a way out.
 *
 * The title is a styled `<p>`, not a heading, deliberately: an empty state sits
 * in different places in the outline on different pages (straight under the h1,
 * or inside an h2 section), and a fixed level would skip one somewhere.
 */
export function EmptyState({
  icon,
  title,
  children,
  actions,
  tone = 'primary',
  compact = false,
  className,
}: {
  icon: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  tone?: keyof typeof EMPTY_TONE;
  /** Inside a section that already has a heading: less height, smaller arch. */
  compact?: boolean;
  className?: string;
}) {
  return (
    <Enter>
      <Card
        variant="flat"
        className={cn('border-dashed border-border-strong shadow-xs', className)}
      >
        <div
          className={cn(
            'flex flex-col items-center gap-5 text-center',
            compact ? 'px-6 py-10' : 'px-6 py-14 sm:px-12 sm:py-16',
          )}
        >
          <Arch
            bordered
            className={cn(
              // `:not([data-decorative])`: the arch's own gold frame is an svg
              // child too, and sizing it like an icon shrank it to a corner.
              'grid place-items-center',
              compact
                ? 'h-20 w-16 [&>svg:not([data-decorative])]:size-6'
                : 'h-24 w-20 [&>svg:not([data-decorative])]:size-7',
              EMPTY_TONE[tone],
            )}
          >
            {icon}
          </Arch>
          <div className="flex max-w-lg flex-col gap-2">
            <p className="font-display text-xl leading-tight tracking-[-0.01em] text-foreground">
              {title}
            </p>
            {children && (
              <p className="text-sm leading-relaxed text-muted-foreground">{children}</p>
            )}
          </div>
          {actions && <div className="flex flex-wrap justify-center gap-3">{actions}</div>}
        </div>
      </Card>
    </Enter>
  );
}

/* ─── Rows ────────────────────────────────────────────────────────────────── */

/**
 * A dense list as one surface: a single card with hairline dividers, instead of
 * a stack of separately-shadowed cards. At sixty rows that is the difference
 * between a table and a pile.
 *
 * `as="ol"` for anything whose order is the point (the audit trail).
 */
export function RowList({
  children,
  as: Tag = 'ul',
  className,
}: {
  children: ReactNode;
  as?: 'ul' | 'ol';
  className?: string;
}) {
  return (
    <Card className={cn('shadow-xs', className)}>
      <Tag className="divide-y divide-border">{children}</Tag>
    </Card>
  );
}

/**
 * One row of a `RowList`. A real `<li>` — several e2e specs locate rows by
 * `getByRole('listitem')` — that cascades in on the CSS entrance (80 ms a step,
 * capped so the sixtieth row does not trail by five seconds).
 *
 * The hover wash is `surface-sunken` over `surface`, both of which every text
 * token is measured against in the contrast gate, so nothing inside loses AA on
 * hover. A row with a stretched link is `relative` so the link's `::after`
 * covers exactly the row.
 */
export function Row({
  children,
  index = 0,
  className,
  id,
}: {
  children: ReactNode;
  index?: number;
  className?: string;
  /** A fragment target, so another page can link to this exact row. */
  id?: string;
}) {
  return (
    <Enter
      as="li"
      id={id}
      step={Math.min(index, 6)}
      className={cn(
        'relative px-4 py-4 transition-colors duration-200 first:rounded-t-xl last:rounded-b-xl sm:px-5',
        'focus-within:bg-surface-sunken/70 hover:bg-surface-sunken/70',
        className,
      )}
    >
      {children}
    </Enter>
  );
}

/**
 * A stack of cards that each deserve their own surface — a thread preview, a
 * report with its actions, an applicant's pitch. Same cascade as `Row`.
 */
export function CardStack({
  children,
  as: Tag = 'ul',
  className,
}: {
  children: ReactNode;
  as?: 'ul' | 'ol';
  className?: string;
}) {
  return <Tag className={cn('flex flex-col gap-3', className)}>{children}</Tag>;
}

export function StackItem({
  children,
  index = 0,
  className,
}: {
  children: ReactNode;
  index?: number;
  className?: string;
}) {
  return (
    <Enter as="li" step={Math.min(index, 6)} className={className}>
      {children}
    </Enter>
  );
}

/* ─── Toolbars ────────────────────────────────────────────────────────────── */

/**
 * Filter tabs as chips. Links, so every view is a URL; `aria-current` marks the
 * active one for assistive tech, the filled chip marks it for everyone else.
 *
 * `DocumentLink`, not `<Link>`: a tab changes only the search params of the page
 * it is on, which is the navigation shape that never commits on Next 16.2.12 —
 * measured at up to 10 of 10 clicks on `/admin/users` "Everyone". A document
 * navigation lands every time, in ~0.3 s. See `shared/navigation/document-link.tsx`
 * and the ADR-005 amendment.
 *
 * Deliberately not a `<ul>`: specs count `listitem`s on these pages, and a tab
 * strip is navigation, not content.
 */
export function FilterTabs({
  label,
  items,
}: {
  label: string;
  items: ReadonlyArray<{ key: string; href: string; label: string; active: boolean }>;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {items.map((t) => (
        <Chip key={t.key} asChild size="sm" variant={t.active ? 'active' : 'default'}>
          <DocumentLink href={t.href} aria-current={t.active ? 'page' : undefined}>
            {t.label}
          </DocumentLink>
        </Chip>
      ))}
    </nav>
  );
}

/**
 * The bar that holds a page's filters: a quiet raised strip, so the controls
 * read as one instrument rather than loose inputs floating above the list.
 */
export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-end justify-between gap-4 rounded-xl border border-border bg-surface p-3 shadow-xs sm:p-4',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** "13 people". A live region, because filters change it without a reload. */
export function ResultCount({ children }: { children: ReactNode }) {
  return (
    <p className="text-sm text-muted-foreground" role="status">
      {children}
    </p>
  );
}

/* ─── Headings ────────────────────────────────────────────────────────────── */

/**
 * The heading of a section inside a page that already has its h1. A count sits
 * beside the title as part of its accessible name ("Replies 3"), and an action
 * aligns to the end.
 */
export function PanelHeading({
  title,
  count,
  description,
  action,
  id,
}: {
  title: ReactNode;
  count?: number;
  description?: ReactNode;
  action?: ReactNode;
  id?: string;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 id={id} className="flex flex-wrap items-center gap-2.5 type-h3">
          {title}
          {count !== undefined && (
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-surface-sunken px-2 font-sans text-xs font-semibold text-subtle-foreground ring-1 ring-border ring-inset">
              {count}
            </span>
          )}
        </h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/**
 * "← All messages". Sits above a `DashboardHeader`, pulling the header's top
 * padding in so the two read as one block rather than two stacked gaps.
 */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <div className="-mb-6 pt-6 sm:-mb-9 sm:pt-8">
      <Button asChild variant="ghost" size="sm" className="-ms-3">
        <Link href={href}>
          <ArrowLeft aria-hidden="true" />
          {children}
        </Link>
      </Button>
    </div>
  );
}

/* ─── Stat tiles ──────────────────────────────────────────────────────────── */

const STAT_TONE = {
  primary: 'bg-primary-subtle text-primary-subtle-foreground ring-primary/15',
  gold: 'bg-[var(--accent-subtle)] text-[var(--accent-on-subtle)] ring-[var(--color-gold-500)]/30',
  neutral: 'bg-surface-sunken text-muted-foreground ring-border',
} as const;

/**
 * A number worth glancing at. With an `href` the whole tile is one link (a
 * stretched anchor on the label, which stays the accessible name) and it lifts
 * on hover; without one it is a quiet fact.
 *
 * The number counts up once on first view via `CountUp`, which keeps the final
 * value as real text for screen readers. `muted` is for a figure that is
 * structurally zero — "Revenue: not yet charging" — and dims by choosing the
 * muted token, never by fading.
 */
export function StatTile({
  icon,
  value,
  label,
  sub,
  href,
  tone = 'primary',
  muted = false,
  hideValue = false,
}: {
  icon: ReactNode;
  value: number;
  label: string;
  sub?: ReactNode;
  href?: string;
  tone?: keyof typeof STAT_TONE;
  muted?: boolean;
  /** For a tile that is a door rather than a figure. */
  hideValue?: boolean;
}) {
  return (
    <Card interactive={href ? 'subtle' : false} className="h-full">
      <div className="flex h-full flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="pt-1 text-sm font-medium text-subtle-foreground">
            {href ? (
              <Link href={href} className="after:absolute after:inset-0 after:content-['']">
                {label}
              </Link>
            ) : (
              label
            )}
          </p>
          <span
            aria-hidden="true"
            className={cn(
              'grid size-9 shrink-0 place-items-center rounded-lg ring-1 ring-inset [&_svg]:size-4',
              STAT_TONE[muted ? 'neutral' : tone],
            )}
          >
            {icon}
          </span>
        </div>
        <div className="mt-auto flex flex-col gap-1.5">
          {hideValue ? (
            /* Same line box as the figure, so a row of tiles keeps one baseline. */
            <p className="flex h-9 items-end gap-1.5 font-display text-2xl leading-none text-foreground">
              Open
              <ArrowUpRight className="mb-0.5 size-5 text-muted-foreground" aria-hidden="true" />
            </p>
          ) : (
            <p
              className={cn(
                'h-9 font-display text-4xl leading-none tracking-[-0.02em]',
                muted ? 'text-muted-foreground' : 'text-foreground',
              )}
            >
              <CountUp to={value} />
            </p>
          )}
          {sub && <p className="text-xs leading-relaxed text-muted-foreground">{sub}</p>}
        </div>
      </div>
    </Card>
  );
}

/* ─── Skeletons ───────────────────────────────────────────────────────────── */

/** Mirrors `DashboardHeader`: optional overline, title, one line of description, the rule. */
export function HeaderSkeleton({ overline = true }: { overline?: boolean }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-5 pt-8 pb-6 sm:pt-12">
      <div className="flex flex-col gap-3">
        {overline && <Skeleton className="h-3 w-24" />}
        <Skeleton className="h-10 w-64 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-px w-full" />
    </div>
  );
}

/** Mirrors a `RowList` of `Row`s: a title line, a meta line, an action at the end. */
export function RowListSkeleton({ rows = 6, action = true }: { rows?: number; action?: boolean }) {
  return (
    <div aria-hidden="true" className="rounded-xl border border-border bg-surface shadow-xs">
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="flex items-center justify-between gap-4 border-b border-border px-4 py-4 last:border-b-0 sm:px-5"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton
              className={cn('h-4', i % 3 === 0 ? 'w-2/5' : i % 3 === 1 ? 'w-1/3' : 'w-1/2')}
            />
            <Skeleton className="h-3 w-3/5" />
          </div>
          {action && <Skeleton className="hidden h-8 w-24 rounded-lg sm:block" />}
        </div>
      ))}
    </div>
  );
}

/** Mirrors a `StatTile`. */
export function StatTileSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex h-full flex-col gap-4 rounded-xl border border-border bg-surface p-5 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <Skeleton className="mt-1 h-4 w-28" />
        <Skeleton className="size-9 rounded-lg" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-9 w-16" />
        <Skeleton className="h-3 w-36" />
      </div>
    </div>
  );
}

/** Mirrors a card in a `CardStack`: a heading line, meta, two lines of body. */
export function CardStackSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3">
      {Array.from({ length: cards }, (_, i) => (
        <div
          key={i}
          className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-4 w-48 max-w-[60%]" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-3/5" />
        </div>
      ))}
    </div>
  );
}
