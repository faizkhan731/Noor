import { SCHOLAR_TITLES, type ScholarTitle } from '@/config/site';

import { EMPTY_FILTERS, type SearchFilters } from './search-params';

/**
 * What `[category]` means in `/[country]/[state]/[city]/[category]`.
 *
 * The planning suite is not decisive about this, and it is worth being explicit
 * rather than guessing quietly. `docs/02` C16 names the route; C13 lists
 * "category" and "service" as separate filters, which reads as
 * `services.category`; C2 calls the hero's single "What are you looking for?"
 * control a "category" — and that control offers **titles and services in one
 * list**, grouped `By title` / `By service`.
 *
 * This takes C2's reading, for three reasons:
 *
 *  1. Those two namespaces are the only ones already in public URLs (`?title=`,
 *     `?service=`), so nothing new is invented. The city page has been emitting
 *     "Hafiz in Lucknow" links into `/scholars?city=…&title=hafiz` since M2; this
 *     route is simply the crawlable destination those links deserved.
 *  2. They are the words people search. `services.category` has four values —
 *     `masjid`, `occasion`, `teaching`, `guidance` — which are internal grouping
 *     words. "hafiz in lucknow" is a query; "teaching in lucknow" is not.
 *  3. PRD §7 measures "organic sessions on city×category pages" against queries,
 *     and a four-page taxonomy cannot carry a long tail.
 *
 * A title and a service must never share a slug, or one would silently shadow the
 * other. `supabase/tests/taxonomy.test.sql` asserts the two namespaces stay
 * disjoint in the database, so adding a service called `imam` fails the build.
 */

export type CategoryRef =
  | { kind: 'title'; slug: ScholarTitle; label: string; description: string }
  | { kind: 'service'; slug: string; label: string; description: string; involvesMinors: boolean };

/** Titles are a fixed, code-side vocabulary — no database read needed. */
export const TITLE_CATEGORIES: CategoryRef[] = SCHOLAR_TITLES.map((t) => ({
  kind: 'title',
  slug: t.value,
  label: t.label,
  description: t.description,
}));

export function findTitleCategory(slug: string): CategoryRef | null {
  return TITLE_CATEGORIES.find((c) => c.slug === slug) ?? null;
}

/**
 * The filter set this category corresponds to on `/scholars`.
 *
 * One function so the heading, the "see all" link, the interlinks and the
 * canonical URL cannot disagree about what the page is showing.
 */
export function categoryFilters(category: CategoryRef, citySlug: string): SearchFilters {
  return {
    ...EMPTY_FILTERS,
    city: citySlug,
    titles: category.kind === 'title' ? [category.slug] : [],
    services: category.kind === 'service' ? [category.slug] : [],
  };
}

/**
 * "Hafiz in Lucknow" / "Qur’an teaching in Lucknow".
 *
 * A title names a person and a service names an activity, so the same sentence
 * frame reads correctly for both only because "in <city>" is doing the work. Kept
 * in one place because it is the page's `<h1>`, its `<title>` and its breadcrumb.
 */
export function categoryHeading(category: CategoryRef, cityName: string): string {
  return `${category.label} in ${cityName}`;
}

/** The plural, for a count sentence: "3 Hafiz are listed" reads badly otherwise. */
export function categoryNoun(category: CategoryRef, count: number): string {
  if (category.kind === 'service') {
    return count === 1 ? 'scholar offers this' : 'scholars offer this';
  }
  return count === 1 ? 'scholar holds this title' : 'scholars hold this title';
}
