import Link from 'next/link';
import { Info } from 'lucide-react';

import type { ResolvedLocationSearch } from '../queries';
import type { Unmatched } from '../resolve';
import { buildUrl, type SearchFilters } from '../search-params';

const WHAT: Record<Unmatched['key'], string> = {
  city: 'a city or state we list yet',
  state: 'a state we list yet',
  service: 'a service we list',
  category: 'a title or service we list',
};

/** The patch that removes one unmatched value from the URL. */
function removal(filters: SearchFilters, item: Unmatched): Partial<SearchFilters> {
  switch (item.key) {
    case 'city':
      return { city: undefined };
    case 'state':
      return { state: undefined };
    case 'service':
      return { services: filters.services.filter((s) => s !== item.text) };
    case 'category':
      return { categories: [] };
  }
}

/**
 * What the visitor asked for and did not get.
 *
 * The free-text city used to be dropped without a word when it matched no slug,
 * so "Hydrabad" — or, before resolution was case-insensitive, "Hyderabad" —
 * returned every scholar in the country under a heading that did not mention a
 * place. A search that ignores part of the question has to say so, and offer
 * the nearest thing it does understand.
 *
 * Body copy, so Zone 3: no ornament, and the links are foreground text rather
 * than a tinted colour on the sunken surface.
 */
export function UnmatchedNotice({ resolved }: { resolved: ResolvedLocationSearch }) {
  const { filters, unmatched } = resolved;
  if (unmatched.length === 0) return null;

  const href = (patch: Partial<SearchFilters>) =>
    buildUrl('/scholars', { ...filters, ...patch, page: 1 });

  return (
    <ul className="flex flex-col gap-2">
      {unmatched.map((item) => (
        <li
          key={`${item.key}:${item.text}`}
          className="flex items-start gap-2.5 rounded-lg border border-border bg-surface-sunken px-4 py-3 text-sm text-foreground"
        >
          <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <p className="leading-relaxed">
            <span className="font-medium">“{item.text}”</span> isn’t {WHAT[item.key]}, so it was not
            applied to these results.{' '}
            {item.suggestion && (
              <>
                <Link
                  href={href(item.suggestion.patch)}
                  scroll={false}
                  className="font-medium underline underline-offset-4 hover:no-underline"
                >
                  Search {item.suggestion.label} instead
                </Link>
                <span aria-hidden="true"> · </span>
              </>
            )}
            <Link
              href={href(removal(filters, item))}
              scroll={false}
              className="font-medium underline underline-offset-4 hover:no-underline"
            >
              Remove it
            </Link>
          </p>
        </li>
      ))}
    </ul>
  );
}
