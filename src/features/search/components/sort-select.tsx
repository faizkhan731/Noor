'use client';

import { useResilientRouter } from '@/shared/navigation/resilient-router';
import { Select } from '@/shared/ui/field';
import { buildUrl, SORT_OPTIONS, type SearchFilters, type SortValue } from '../search-params';

/**
 * Sort control.
 *
 * Client-side only for the navigation itself — the value comes from the URL, so
 * a shared link reproduces the exact ordering. Without JS the select still
 * renders with the correct value; it simply does not navigate, which is why
 * sort is also reachable as a plain link from the results header on the server.
 */
export function SortSelect({ filters }: { filters: SearchFilters }) {
  const router = useResilientRouter();

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
      <label
        htmlFor="sort"
        className="shrink-0 text-sm font-medium text-subtle-foreground max-sm:sr-only"
      >
        Sort by
      </label>
      <Select
        id="sort"
        name="sort"
        value={filters.sort}
        onChange={(e) => {
          const next = e.target.value as SortValue;
          /*
            No `disabled={pending}` any more. It came from `useTransition`, whose
            pending flag tracks the *router*, not the sort — so when a
            programmatic navigation failed to commit (see
            `shared/navigation/resilient-router.ts`) the control locked itself
            permanently. A select that cannot be changed back is worse than one
            that briefly shows the old value.
          */
          router.push(buildUrl('/scholars', { ...filters, sort: next, page: 1 }), {
            scroll: false,
          });
        }}
        className="h-11 w-full min-w-0 text-base sm:w-auto sm:min-w-44"
      >
        {SORT_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </div>
  );
}
