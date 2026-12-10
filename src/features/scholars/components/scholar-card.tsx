import Link from 'next/link';
import { ArrowRight, Briefcase, Globe, Languages, MapPin, Star, Users } from 'lucide-react';


import { SCHOLAR_TITLES } from '@/config/site';
import { formatSalaryRange } from '@/lib/format/money';
import { cn } from '@/lib/utils/cn';
import { Button } from '@/shared/ui/button';
import { Badge } from '@/shared/ui/badge';
import { Card } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import type { ScholarSummary } from '../types';
import { MonogramAvatar } from './monogram-avatar';
import { SaveButton } from './save-button';
import { VerifiedLine } from './verified-line';

const TITLE_LABEL = new Map(SCHOLAR_TITLES.map((t) => [t.value, t.label]));

/**
 * The hover treatment, shared with the skeleton so the two never disagree.
 *
 * `interactive="subtle"` (the neutral lift) plus a gold edge on hover and on
 * keyboard focus within: a results grid of twelve gold *glows* reads as noise
 * (docs/ui-premium-guide §3), but a gold *edge* on the one card under the
 * pointer is punctuation. The edge is a border-colour (`edge-gold`), never a
 * box-shadow, so it composes with the lift's shadow rather than replacing it.
 */
const CARD_HOVER = 'hover:edge-gold focus-within:edge-gold';

export function ScholarCard({
  scholar,
  className,
  priority = false,
  /**
   * Save state. Optional: a card rendered where the viewer's bookmarks are not
   * known (the home page's featured strip, a public city page) simply omits the
   * control rather than rendering a button that lies about its state.
   */
  saved,
  signedIn = false,
  layout = 'card',
}: {
  scholar: ScholarSummary;
  className?: string;
  priority?: boolean;
  saved?: boolean;
  signedIn?: boolean;
  /**
   * `row` is the v3 list card (results pages): arch avatar, name, one line of
   * facts, verified line, and the rate with one button. `card` is the compact
   * stacked form for grids (home, similar, dashboard).
   */
  layout?: 'card' | 'row';
}) {
  const rate = formatSalaryRange(
    scholar.salaryMinMinor,
    scholar.salaryMaxMinor,
    scholar.salaryCurrency,
    scholar.salaryPeriod,
  );

  const location = [scholar.cityName, scholar.stateName].filter(Boolean).join(', ');

  const mode =
    scholar.teachesOnline && scholar.teachesOffline
      ? { icon: Globe, label: 'Online & in person' }
      : scholar.teachesOnline
        ? { icon: Globe, label: 'Online' }
        : { icon: Users, label: 'In person' };

  if (layout === 'row') {
    const modeText =
      scholar.teachesOnline && scholar.teachesOffline
        ? 'Online and in person'
        : scholar.teachesOnline
          ? 'Online'
          : 'In person';
    return (
      <Card
        variant="flat"
        className={cn(
          'group relative flex flex-col gap-5 rounded-[var(--radius-xl)] border border-border bg-surface p-5 transition-colors focus-within:border-primary hover:border-primary sm:flex-row sm:items-center sm:gap-7 sm:p-7',
          className,
        )}
      >
        <MonogramAvatar
          name={scholar.fullName}
          src={scholar.avatarUrl}
          priority={priority}
          className="h-[7rem] w-[5.75rem]"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h3 className="font-display text-2xl leading-tight text-balance text-heading sm:text-[1.75rem]">
            <Link
              href={`/scholars/${scholar.slug}`}
              prefetch={false}
              className="hover:text-primary focus-visible:outline-none"
            >
              {scholar.fullName}
            </Link>
          </h3>
          <p className="text-base text-muted-foreground">
            {[location || null, modeText].filter(Boolean).join(' · ')}
          </p>
          {scholar.headline && (
            <p className="line-clamp-2 text-pretty text-subtle-foreground">{scholar.headline}</p>
          )}
          <VerifiedLine
            level={scholar.verificationLevel}
            verifiedAt={scholar.verifiedAt}
            className="mt-1"
          />
        </div>
        <div className="flex flex-col gap-3 sm:w-52 sm:shrink-0">
          <div className="flex items-end justify-between gap-3 sm:block">
            <div>
              <p className="text-sm text-muted-foreground">{rate ? 'From' : 'Fees'}</p>
              <p className="font-display text-2xl leading-tight text-heading">
                {rate ?? 'On request'}
              </p>
            </div>
            {saved !== undefined && (
              <div className="relative z-10 sm:hidden">
                <SaveButton
                  scholarId={scholar.id}
                  scholarName={scholar.fullName}
                  saved={saved}
                  signedIn={signedIn}
                />
              </div>
            )}
          </div>
          {/* The stretched link is the button itself, so the whole card is one
              target and the 2px focus outline is drawn on the card edge. */}
          <Button asChild size="sm" className="w-full">
            <Link
              href={`/scholars/${scholar.slug}`}
              prefetch={false}
              className="after:absolute after:inset-0 after:rounded-[var(--radius-xl)] after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[var(--focus-ring)] focus-visible:outline-none"
            >
              View profile<span className="sr-only"> of {scholar.fullName}</span>
            </Link>
          </Button>
          {saved !== undefined && (
            <div className="relative z-10 hidden self-end sm:block">
              <SaveButton
                scholarId={scholar.id}
                scholarName={scholar.fullName}
                saved={saved}
                signedIn={signedIn}
              />
            </div>
          )}
        </div>
      </Card>
    );
  }

  return (
    /*
      No `overflow-hidden` on the Card, and no ornament inside it. The first
      would clip the stretched link's 2px-offset focus outline (WCAG 2.4.11);
      the second would sit behind card metadata, which is Zone 3 (ADR-007).
      The card is premium by surface, elevation and hierarchy instead.
    */
    <Card
      variant="elevated"
      interactive="subtle"
      className={cn('group flex h-full flex-col', CARD_HOVER, className)}
    >
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <MonogramAvatar
            name={scholar.fullName}
            src={scholar.avatarUrl}
            priority={priority}
            className="h-[7.25rem] w-[5.5rem]"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-1">
            {/*
              The whole card is clickable via this stretched link rather than by
              wrapping the card in an <a>: nesting the rating and badges inside a
              link would make a screen reader announce one enormous link label.
              Wraps to two lines rather than truncating — a clipped name is the
              worst thing on the card to clip.
            */}
            <h3 className="line-clamp-2 min-h-[2.5rem] font-display text-xl leading-tight tracking-[-0.01em] text-balance text-heading">
              <Link
                href={`/scholars/${scholar.slug}`}
                /* A result grid does not prefetch: Next 16's segment cache issues
                   one request per segment, so a grid of cards wedges the client
                   router (`shared/layout/nav-prefetch.ts` has the measurement).
                   `/scholars/[slug]` is partially prerendered, so the click lands
                   on a complete shell, not a spinner. */
                prefetch={false}
                className="transition-colors group-hover:text-primary after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[var(--focus-ring)]"
              >
                {scholar.fullName}
              </Link>
            </h3>

            {location && (
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{location}</span>
              </p>
            )}

            {/* The trust mark is the card's second-loudest element, after the
                name: gold, medium size, on its own line. */}
            <VerifiedLine
              level={scholar.verificationLevel}
              verifiedAt={scholar.verifiedAt}
              className="mt-1"
            />
          </div>

          {/*
            `relative z-10` lifts the button above the stretched link's
            pseudo-element, which otherwise covers the entire card and swallows
            the click.
          */}
          {saved !== undefined && (
            <div className="relative z-10 -me-2 -mt-2">
              <SaveButton
                scholarId={scholar.id}
                scholarName={scholar.fullName}
                saved={saved}
                signedIn={signedIn}
              />
            </div>
          )}
        </div>

        <p className="mt-5 line-clamp-2 min-h-[3rem] text-[0.9375rem] leading-relaxed text-pretty text-subtle-foreground">
          {scholar.headline}
        </p>

        {scholar.titles.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Titles held">
            {scholar.titles.map((title) => (
              <li key={title}>
                <Badge variant="primary">{TITLE_LABEL.get(title) ?? title}</Badge>
              </li>
            ))}
          </ul>
        )}

        {/* Quiet metadata: one muted line of facts, languages beneath. */}
        <dl className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-5 text-sm text-muted-foreground">
          {scholar.ratingCount > 0 && (
            <div className="flex items-center gap-1.5">
              <Star
                className="size-3.5 fill-[var(--color-gold-500)] text-[var(--color-gold-600)]"
                aria-hidden="true"
              />
              <dt className="sr-only">Rating</dt>
              <dd data-tabular>
                <span className="font-semibold text-foreground">
                  {scholar.ratingAvg.toFixed(1)}
                </span>{' '}
                <span>({scholar.ratingCount})</span>
              </dd>
            </div>
          )}
          {scholar.yearsExperience != null && (
            <div className="flex items-center gap-1.5">
              <Briefcase className="size-3.5" aria-hidden="true" />
              <dt className="sr-only">Experience</dt>
              <dd data-tabular>
                {scholar.yearsExperience} {scholar.yearsExperience === 1 ? 'yr' : 'yrs'}
              </dd>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <mode.icon className="size-3.5" aria-hidden="true" />
            <dt className="sr-only">Teaching mode</dt>
            <dd>{mode.label}</dd>
          </div>
          {scholar.languages.length > 0 && (
            <div className="flex min-w-0 basis-full items-center gap-1.5">
              <Languages className="size-3.5 shrink-0" aria-hidden="true" />
              <dt className="sr-only">Languages</dt>
              <dd className="truncate">{scholar.languages.join(' · ')}</dd>
            </div>
          )}
        </dl>
      </div>

      {/* The rate band: the decision number, set apart on a tint so every card
          in a row ends on the same line regardless of how much copy sits above. */}
      <div className="flex items-center justify-between gap-3 rounded-b-xl border-t border-[var(--carve-line)] bg-surface-sunken px-5 py-3.5 sm:px-6">
        <p className="flex min-w-0 flex-col">
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {rate ? 'Rate' : 'Fees'}
          </span>
          <span
            className={cn(
              'font-display text-[1.375rem] leading-snug',
              rate ? 'text-heading' : 'text-subtle-foreground',
            )}
          >
            {rate ?? 'On request'}
          </span>
        </p>
        {/* A visual cue only — the stretched link above is the control. */}
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-primary ring-1 ring-[var(--gold-hairline)] transition-colors group-hover:bg-primary group-hover:text-primary-foreground"
        >
          <ArrowRight className="size-4 rtl:-scale-x-100" />
        </span>
      </div>
    </Card>
  );
}

/**
 * Geometry-matched skeleton: same portrait dimensions, same line count, same
 * divider position, so nothing shifts when the real card streams in.
 */
export function ScholarCardSkeleton({
  className,
  layout = 'card',
}: {
  className?: string;
  layout?: 'card' | 'row';
}) {
  if (layout === 'row') {
    return (
      <Card
        variant="flat"
        className={cn('flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:gap-7 sm:p-7', className)}
      >
        <Skeleton className="h-[7rem] w-[5.75rem] shrink-0 arch-pointed" />
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <Skeleton className="h-7 w-3/5" />
          <Skeleton className="h-4 w-2/5" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="flex flex-col gap-3 sm:w-52">
          <Skeleton className="h-4 w-10" />
          <Skeleton className="h-7 w-36" />
          <Skeleton className="h-12 w-full" />
        </div>
      </Card>
    );
  }
  return (
    <Card variant="elevated" className={cn('flex h-full flex-col', className)}>
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <Skeleton className="h-[7.25rem] w-[5.5rem] shrink-0 arch-pointed" />
          <div className="flex min-w-0 flex-1 flex-col gap-2.5 pt-1.5">
            <Skeleton className="h-5 w-3/5" />
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-5 w-28 rounded-full" />
          </div>
        </div>
        <Skeleton className="mt-5 h-3.5 w-full" />
        <Skeleton className="mt-2 h-3.5 w-4/5" />
        <div className="mt-4 flex gap-1.5">
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-5 w-14 rounded-full" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
        <div className="mt-5 flex flex-col gap-2.5 border-t border-border pt-4">
          <Skeleton className="h-3.5 w-3/5" />
          <Skeleton className="h-3.5 w-2/5" />
        </div>
      </div>
      <div className="flex items-center justify-between rounded-b-xl border-t border-[var(--carve-line)] bg-surface-sunken px-5 py-3.5 sm:px-6">
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-3 w-10" />
          <Skeleton className="h-5 w-32" />
        </div>
        <Skeleton className="h-4 w-24" />
      </div>
    </Card>
  );
}
