import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { cn } from '@/lib/utils/cn';
import { buildUrl, type SearchFilters } from '../search-params';

/**
 * Real pagination, as links.
 *
 * Not "load more": every page must have its own crawlable URL, or the long tail
 * of scholars past the first twelve is invisible to search engines — which for
 * a directory is most of the inventory.
 */
export function Pagination({
  filters,
  page,
  pageCount,
}: {
  filters: SearchFilters;
  page: number;
  pageCount: number;
}) {
  if (pageCount <= 1) return null;

  // A compact window around the current page, always including first and last.
  const pages: (number | 'gap')[] = [];
  const push = (n: number) => {
    if (!pages.includes(n)) pages.push(n);
  };
  push(1);
  if (page - 1 > 2) pages.push('gap');
  for (let n = Math.max(2, page - 1); n <= Math.min(pageCount - 1, page + 1); n += 1) push(n);
  if (page + 1 < pageCount - 1) pages.push('gap');
  if (pageCount > 1) push(pageCount);

  const link = (n: number) => buildUrl('/scholars', { ...filters, page: n });

  const base =
    'inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors';
  const idle =
    'border-border bg-surface text-subtle-foreground shadow-xs hover:border-primary/40 hover:text-foreground';
  // Not `opacity-50`: a faded colour is not the colour the contrast gate
  // measured. The disabled end-stop is quiet by choosing quieter tokens.
  const off = 'border-border bg-surface-sunken text-muted-foreground';

  return (
    <nav
      aria-label="Pagination"
      className="mt-12 flex flex-wrap items-center justify-center gap-1.5 border-t border-border pt-8"
    >
      {page > 1 ? (
        <Link href={link(page - 1)} rel="prev" className={cn(base, idle, 'sm:pe-4')}>
          <ChevronLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Previous</span>
          <span className="sr-only"> page</span>
        </Link>
      ) : (
        <span className={cn(base, off, 'sm:pe-4')} aria-hidden="true">
          <ChevronLeft className="size-4 rtl:-scale-x-100" />
          <span className="hidden sm:inline">Previous</span>
        </span>
      )}

      {pages.map((p, i) =>
        p === 'gap' ? (
          <span key={`gap-${i}`} className="px-1 text-muted-foreground" aria-hidden="true">
            …
          </span>
        ) : (
          <Link
            key={p}
            href={link(p)}
            aria-current={p === page ? 'page' : undefined}
            data-tabular
            className={cn(
              base,
              p === page ? 'border-primary bg-primary text-primary-foreground shadow-sm' : idle,
            )}
          >
            {p}
            {p === page && <span className="sr-only"> (current page)</span>}
          </Link>
        ),
      )}

      {page < pageCount ? (
        <Link href={link(page + 1)} rel="next" className={cn(base, idle, 'sm:ps-4')}>
          <span className="sr-only sm:not-sr-only">Next</span>
          <span className="sr-only"> page</span>
          <ChevronRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        </Link>
      ) : (
        <span className={cn(base, off, 'sm:ps-4')} aria-hidden="true">
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="size-4 rtl:-scale-x-100" />
        </span>
      )}
    </nav>
  );
}
