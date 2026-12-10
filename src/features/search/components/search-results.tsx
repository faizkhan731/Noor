import Link from 'next/link';
import type { CSSProperties } from 'react';
import { SlidersHorizontal } from 'lucide-react';

import { getBookmarkedIds } from '@/features/scholars/bookmarks';
import { ScholarCard, ScholarCardSkeleton } from '@/features/scholars/components/scholar-card';
import { getSessionContext } from '@/lib/auth/session';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';
import { getCatalogue, resolveSearch, searchScholars } from '../queries';
import { canonicalQuery } from '../saved-query';
import { findSavedSearch } from '../saved-searches';
import {
  buildUrl,
  clearAllHref,
  countActiveFilters,
  PAGE_SIZE,
  parseSearchParams,
  type RawSearchParams,
} from '../search-params';
import { ActiveFilters } from './active-filters';
import { FilterPanel } from './filter-panel';
import { MobileFilterSheet } from './mobile-filter-sheet';
import { NoResults } from './no-results';
import { Pagination } from './pagination';
import { SaveSearchButton } from './save-search-button';
import { SortSelect } from './sort-select';
import { UnmatchedNotice } from './unmatched-notice';

/**
 * Everything that depends on `searchParams`.
 *
 * Kept in one component so the page above it stays a static shell: under Cache
 * Components, awaiting searchParams anywhere opts that subtree out of
 * prerendering, and this is the subtree we are willing to pay for.
 */
export async function SearchResults({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const parsed = parseSearchParams(await searchParams);
  const catalogue = await getCatalogue();
  // Free-text city/state, `category=`, unknown slugs — resolved once, and every
  // part of the page below renders from the same answer.
  const resolved = await resolveSearch(parsed, catalogue);
  const { filters, city, state } = resolved;

  const { items, total, page, pageCount } = await searchScholars(resolved, catalogue);

  /*
    Which of these the viewer has already saved.

    Read *after* the search, and only for the ids on this page — a bookmark
    lookup over the whole table to decorate twelve cards would be the classic
    N+1 turned inside out. Signed-out visitors skip the query entirely and get
    cards with a save button that prompts them to sign in, rather than no button
    at all: the affordance is how they find out the feature exists.
  */
  const session = await getSessionContext();
  const saved = session
    ? await getBookmarkedIds(
        session.user.id,
        items.map((s) => s.id),
      )
    : new Set<string>();

  /*
    Whether this exact search is one the viewer has saved. Only a search with a
    filter is saveable — "every scholar" is not a search worth watching — and
    only a signed-in viewer can have one, so neither case costs a query.
  */
  const savedQuery = canonicalQuery(resolved);
  const savedSearch =
    session && savedQuery ? await findSavedSearch(session.user.id, savedQuery) : null;
  const saveSearch = savedQuery ? (
    <SaveSearchButton savedId={savedSearch?.id ?? null} signedIn={Boolean(session)} />
  ) : null;

  const placeName = city?.name ?? state?.name;
  const noun = total === 1 ? 'scholar' : 'scholars';
  const heading = placeName ? `${total} ${noun} in ${placeName}` : `${total} ${noun}`;

  const activeCount = countActiveFilters(filters);
  const clearHref = clearAllHref(filters);
  const first = (page - 1) * PAGE_SIZE + 1;
  const last = first + items.length - 1;
  // Results exist, but not on this page — a stale link, or `?page=` edited by
  // hand. Distinct from "nothing matched", which offers to widen the search;
  // widening is the wrong advice when the search is fine.
  const pastTheEnd = items.length === 0 && total > 0;

  return (
    <div className="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10 xl:gap-12">
      {/* Desktop sidebar. Hidden below lg, where the sheet takes over — the
          same <FilterPanel> is rendered in both, with a distinct `idPrefix` so
          the duplicated form controls do not collide on `id`/`htmlFor`.

          Sticky, with its own scroll: thirteen services and seven titles make
          the panel taller than a laptop screen, and a sidebar that scrolls away
          with the results is one the visitor has to go back up for. */}
      <aside className="hidden lg:block">
        <div className="sticky top-24 flex max-h-[calc(100dvh-7rem)] flex-col rounded-xl border border-border bg-surface shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
            <p className="flex items-center gap-2 font-display text-lg leading-none">
              <SlidersHorizontal className="size-4 text-primary" aria-hidden="true" />
              Refine
            </p>
            {activeCount > 0 && (
              <Link
                href={clearHref}
                scroll={false}
                className="text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                Clear all<span className="sr-only"> filters</span>
              </Link>
            )}
          </div>
          <div className="overflow-y-auto overscroll-contain px-5 pt-1 pb-3">
            <FilterPanel filters={filters} catalogue={catalogue} idPrefix="d" />
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <div className="mb-7 flex flex-col gap-4 border-b border-border pb-5">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
            <div className="flex flex-col gap-1">
              {/* Announced so a filter change is perceivable without sighted
                  scanning of the grid.

                  An <h2>, not an <h1>: the page's subject is "Find a scholar you
                  can trust", and a result count that changes on every filter
                  click has no business being the document's top-level heading.
                  It also restores the outline — h1 → h2 → h3 cards, with no
                  skipped level for the card titles to trip over. */}
              <h2 className="type-h2" aria-live="polite">
                {heading}
              </h2>
              <p className="text-sm text-muted-foreground" data-tabular>
                {total === 0
                  ? 'Try widening a filter below.'
                  : pastTheEnd
                    ? `There ${pageCount === 1 ? 'is' : 'are'} ${pageCount} ${pageCount === 1 ? 'page' : 'pages'} of results`
                    : pageCount > 1
                      ? `Showing ${first}–${last} · page ${page} of ${pageCount}`
                      : filters.verified
                        ? 'Every one Sanad Verified'
                        : 'Each profile states what Noor has checked'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <MobileFilterSheet activeCount={activeCount} total={total} clearHref={clearHref}>
                <FilterPanel filters={filters} catalogue={catalogue} idPrefix="m" />
              </MobileFilterSheet>
              <SortSelect filters={filters} />
              {saveSearch}
            </div>
          </div>

          <ActiveFilters resolved={resolved} catalogue={catalogue} />
          <UnmatchedNotice resolved={resolved} />
        </div>

        {pastTheEnd ? (
          <PastTheEnd
            firstHref={buildUrl('/scholars', { ...filters, page: 1 })}
            lastHref={buildUrl('/scholars', { ...filters, page: pageCount })}
            pageCount={pageCount}
          />
        ) : items.length === 0 ? (
          <NoResults
            filters={filters}
            placeName={placeName ?? null}
            hasPlace={Boolean(city || state)}
            notify={
              savedQuery ? (
                <SaveSearchButton
                  prominent
                  savedId={savedSearch?.id ?? null}
                  signedIn={Boolean(session)}
                />
              ) : null
            }
          />
        ) : (
          <>
            {/* A short CSS cascade on arrival — server-rendered, so nothing is
                held invisible waiting for hydration, and capped at six steps so
                the twelfth card is not left trailing. Not <Stagger>: results
                arrive by URL navigation and must never depend on client JS to
                appear (docs/ui-premium-guide §4). */}
            <ul className="grid gap-5 sm:grid-cols-2 sm:gap-6 2xl:grid-cols-3">
              {items.map((scholar, i) => (
                <li
                  key={scholar.id}
                  className="enter-fade-up"
                  style={{ '--enter-step': Math.min(i, 6) } as CSSProperties}
                >
                  <ScholarCard
                    scholar={scholar}
                    priority={i < 3}
                    saved={saved.has(scholar.id)}
                    signedIn={Boolean(session)}
                  />
                </li>
              ))}
            </ul>
            <Pagination filters={filters} page={page} pageCount={pageCount} />
          </>
        )}
      </div>
    </div>
  );
}

function PastTheEnd({
  firstHref,
  lastHref,
  pageCount,
}: {
  firstHref: string;
  lastHref: string;
  pageCount: number;
}) {
  return (
    <div className="flex flex-col items-center gap-5 rounded-2xl border border-border bg-surface px-6 py-12 text-center shadow-sm sm:px-10">
      <div className="flex flex-col items-center gap-2">
        <h3 className="type-h3 text-balance">This page is past the end of the results</h3>
        <p className="max-w-prose text-pretty text-subtle-foreground">
          The link may be from when there were more scholars to show. Nothing about your search
          needs to change.
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button asChild>
          <Link href={lastHref}>
            {pageCount === 1 ? 'See the results' : `Go to the last page (${pageCount})`}
          </Link>
        </Button>
        {pageCount > 1 && (
          <Button asChild variant="outline">
            <Link href={firstHref}>Back to page 1</Link>
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * Geometry-matched to the layout above, sidebar included.
 *
 * A fallback that occupies a different amount of space than the content it
 * stands in for makes the whole page jump when the boundary resolves, which is
 * a layout-shift regression that no test catches and every visitor feels.
 */
export function SearchResultsSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10 xl:gap-12">
      <div className="hidden lg:block">
        <div className="flex flex-col rounded-xl border border-border bg-surface shadow-sm">
          <div className="border-b border-border px-5 py-4">
            <Skeleton className="h-5 w-24" />
          </div>
          <div className="flex flex-col gap-6 px-5 py-5">
            {Array.from({ length: 4 }, (_, g) => (
              <div key={g} className="flex flex-col gap-3">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-4 w-3/5" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="min-w-0">
        <div className="mb-7 flex items-end justify-between gap-3 border-b border-border pb-5">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-9 w-48" />
            <Skeleton className="h-4 w-56" />
          </div>
          <Skeleton className="h-10 w-44" />
        </div>
        <ul className="grid gap-5 sm:grid-cols-2 sm:gap-6 2xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i}>
              <ScholarCardSkeleton />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
