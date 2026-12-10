import { SCHOLAR_TITLES, TIMES_OF_DAY } from '@/config/site';

import type { ResolvedSearch } from './resolve';
import {
  EMPTY_FILTERS,
  toQueryString,
  type RawSearchParams,
  type SearchFilters,
} from './search-params';

/**
 * A saved search, as stored in `saved_searches.query` (migration 0048).
 *
 * Stored **as URL parameters**, not as an internal filter object, so that
 * reading one back is `parseSearchParams()` — the same total, forgiving parser
 * every shared link already goes through. A filter added or renamed later can
 * therefore never make an old saved search crash; at worst a stale key is
 * ignored, exactly as it would be in an old bookmark.
 *
 * Pure: no I/O, so it is unit-tested directly (`tests/unit/saved-query.test.ts`).
 */
export type SavedQuery = Record<string, string | string[]>;

/** Keys that can repeat, and are therefore always stored as sorted arrays. */
const LIST_KEYS = new Set(['title', 'service', 'category', 'lang', 'time']);

/**
 * The canonical form of a search, or null when there is nothing to save.
 *
 * Canonical means two searches that return the same people are byte-for-byte
 * the same JSON — which is what the `(user_id, query)` unique index needs to
 * catch a duplicate:
 *
 *   * the *resolved* filters, so `category=hafiz` and `title=hafiz` are one search;
 *   * the place by its matched slug, not the visitor's spelling, so "Lucknow"
 *     and "lucknow" are one search (unmatched text is kept as typed — it is what
 *     they asked for, and it may match once that city exists);
 *   * no `page` and no `sort` — neither changes *who* matches;
 *   * repeatable values sorted, so `title=qari&title=hafiz` equals the reverse.
 */
export function canonicalQuery(resolved: ResolvedSearch): SavedQuery | null {
  const { filters, city, state, stateFromCityText } = resolved;

  const place: Partial<SearchFilters> = city
    ? { city: city.slug, state: undefined }
    : state
      ? { city: undefined, state: state.slug }
      : { city: filters.city, state: stateFromCityText ? undefined : filters.state };

  const qs = toQueryString({
    ...filters,
    ...place,
    // Folded into titles/services by resolution; never stored twice.
    categories: [],
    sort: EMPTY_FILTERS.sort,
    page: 1,
  });
  if (!qs) return null;

  const out: SavedQuery = {};
  for (const [key, value] of new URLSearchParams(qs)) {
    if (LIST_KEYS.has(key)) {
      const list = (out[key] as string[] | undefined) ?? [];
      list.push(value);
      out[key] = list;
    } else {
      out[key] = value;
    }
  }
  for (const key of Object.keys(out)) {
    const value = out[key];
    if (Array.isArray(value)) out[key] = [...new Set(value)].sort();
  }
  return out;
}

/** A stored query as the `searchParams` shape `parseSearchParams()` reads. */
export function toRawParams(query: SavedQuery): RawSearchParams {
  return { ...query };
}

/** Where a saved search opens: the live search page, as anyone else would link to it. */
export function savedSearchHref(query: SavedQuery): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const v of Array.isArray(value) ? value : [value]) sp.append(key, v);
  }
  const qs = sp.toString();
  return qs ? `/scholars?${qs}` : '/scholars';
}

const TITLE_LABEL = new Map<string, string>(SCHOLAR_TITLES.map((t) => [t.value, t.label]));
const TIME_LABEL = new Map<string, string>(TIMES_OF_DAY.map((t) => [t.value, t.label]));

type LabelCatalogue = {
  services: { slug: string; name: string }[];
  languages: { code: string; name: string }[];
};

/**
 * A readable name for the dashboard and the alert: "Hafiz · Hifz revision in
 * Lucknow · Online". Built from the same labels the filter chips use, so the
 * name matches what the visitor saw on screen when they saved it.
 */
export function savedSearchLabel(resolved: ResolvedSearch, catalogue: LabelCatalogue): string {
  const { filters, city, state } = resolved;

  const what = [
    ...filters.titles.map((t) => TITLE_LABEL.get(t) ?? t),
    ...filters.services.map((s) => catalogue.services.find((x) => x.slug === s)?.name ?? s),
  ];
  const head = what.length > 0 ? what.join(' · ') : 'Scholars';
  const where = city?.name ?? state?.name ?? filters.city ?? filters.state;

  const extras = [
    filters.q ? `“${filters.q}”` : null,
    filters.verified ? 'Sanad Verified' : null,
    filters.imamat ? 'Does Imamat' : null,
    filters.mode === 'online' ? 'Online' : filters.mode === 'offline' ? 'In person' : null,
    ...filters.languages.map((l) => catalogue.languages.find((x) => x.code === l)?.name ?? l),
    ...filters.times.map((t) => TIME_LABEL.get(t) ?? t),
    filters.experience ? `${filters.experience}+ years` : null,
    filters.minRating ? `${filters.minRating}★ and above` : null,
  ].filter((x): x is string => Boolean(x));

  const label = [where ? `${head} in ${where}` : head, ...extras].join(' · ');
  return label.length > 120 ? `${label.slice(0, 117)}…` : label;
}

/**
 * "2 new scholars match “Hafiz in Lucknow”: Bilal Ahmed and Rashid Alam."
 * Names are the public profile names — the same ones every search result shows.
 */
export function alertCopy(label: string, names: string[]): { title: string; body: string } {
  const n = names.length;
  const shown = names.slice(0, 3);
  const list =
    n <= 1
      ? (shown[0] ?? '')
      : n <= 3
        ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`
        : `${shown.join(', ')} and ${n - 3} more`;
  return {
    title: n === 1 ? 'A new scholar matches your search' : `${n} new scholars match your search`,
    body: `${n === 1 ? 'A new scholar matches' : `${n} new scholars match`} “${label}”: ${list}.`,
  };
}
