import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight, SearchX } from 'lucide-react';

import { Arch } from '@/shared/islamic/arch';
import { SignatureDivider } from '@/shared/islamic/signature-divider';
import { Chip } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { countScholars } from '../queries';
import { buildUrl, EMPTY_FILTERS, type SearchFilters } from '../search-params';

type Suggestion = { label: string; href: string; count: number };

/**
 * Empty state with recovery, not an apology.
 *
 * Every suggestion is **counted before it is offered** — a "try this instead"
 * that leads to another empty page is worse than no suggestion at all. The
 * extra queries only run on a path that, by definition, returned nothing.
 */
export async function NoResults({
  filters,
  placeName,
  hasPlace,
  notify,
}: {
  filters: SearchFilters;
  /** The resolved city or state, for the heading. */
  placeName: string | null;
  /** Whether a city or state filter is actually applied (not merely typed). */
  hasPlace: boolean;
  /**
   * "Notify me when one joins" (docs/03 UF-1) — a saved search. A slot, because
   * it reads the session, which this component deliberately does not.
   */
  notify?: ReactNode;
}) {
  const candidates: { label: string; patch: Partial<SearchFilters> }[] = [];

  if (filters.verified) {
    candidates.push({
      label: 'Include scholars awaiting verification',
      patch: { verified: false },
    });
  }
  if (hasPlace) {
    // "Anywhere, online" — the place goes and online teaching becomes the
    // requirement, because someone in another city can only help remotely.
    candidates.push({
      label: 'Search anywhere, online',
      patch: { city: undefined, state: undefined, mode: 'online' },
    });
  }
  if (filters.services.length > 0) {
    candidates.push({ label: 'Any service', patch: { services: [] } });
  }
  if (filters.titles.length > 0) {
    candidates.push({ label: 'Any title', patch: { titles: [] } });
  }
  if (filters.languages.length > 0) {
    candidates.push({ label: 'Any language', patch: { languages: [] } });
  }
  if (filters.maxRate) {
    candidates.push({ label: 'Any budget', patch: { maxRate: undefined, ratePeriod: undefined } });
  }

  const counted = await Promise.all(
    candidates.slice(0, 4).map(async (c): Promise<Suggestion> => {
      const next = { ...filters, ...c.patch, page: 1 };
      return {
        label: c.label,
        href: buildUrl('/scholars', next),
        count: await countScholars(next),
      };
    }),
  );

  const suggestions = counted.filter((s) => s.count > 0).sort((a, b) => b.count - a.count);

  return (
    <div className="flex flex-col items-center gap-7 rounded-2xl border border-border bg-surface lacquer px-6 py-12 text-center shadow-md sm:px-10 sm:py-14">
      {/* No geometry behind this copy: it is body text (Zone 3). The arch is
          the ornament, and it carries no text of its own. */}
      <Arch bordered className="grid h-28 w-22 place-items-center bg-tint text-primary">
        <SearchX className="mt-3 size-8" aria-hidden="true" />
      </Arch>

      <div className="flex flex-col items-center gap-3">
        {/* "Search" in Arabic — an accent above the heading, not a quotation. */}
        <p lang="ar" dir="rtl" className="type-arabic-display" aria-hidden="true">
          ابحث
        </p>
        <h2 className="type-h2 text-balance text-heading">
          {placeName ? `No matching scholars in ${placeName} yet` : 'No matching scholars yet'}
        </h2>
        <p className="max-w-prose text-pretty text-subtle-foreground">
          Noor is new, and some cities are still filling out. Widening one filter usually helps —
          and if you tell us what you were looking for, we will go and find them.
        </p>
      </div>

      {suggestions.length > 0 && (
        <div className="flex w-full flex-col items-center gap-3">
          <p className="type-overline">Widen the search</p>
          <ul className="flex flex-wrap justify-center gap-2.5">
            {suggestions.map((s) => (
              <li key={s.href}>
                <Chip asChild>
                  <Link href={s.href} scroll={false}>
                    {s.label}
                    <span
                      data-tabular
                      className="rounded-full bg-primary-subtle px-1.5 text-xs font-semibold text-primary-subtle-foreground"
                    >
                      {s.count}
                    </span>
                  </Link>
                </Chip>
              </li>
            ))}
          </ul>
        </div>
      )}

      <SignatureDivider size="md" />

      {notify && (
        <div className="flex flex-col items-center gap-2">
          {notify}
          <p className="text-xs text-muted-foreground">
            We will email you and tell you in Noor when a scholar matching this search joins.
          </p>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button asChild variant={notify ? 'outline' : 'primary'}>
          <Link href={buildUrl('/scholars', EMPTY_FILTERS)}>
            Browse all scholars
            <ArrowRight data-icon="trailing" aria-hidden="true" />
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/contact">Tell us who you need</Link>
        </Button>
      </div>
    </div>
  );
}
