import { z } from 'zod';

import { SCHOLAR_TITLES, type ScholarTitle } from '@/config/site';

/**
 * The URL is the state (docs/05 §1).
 *
 * Every filter round-trips through the query string, so results are shareable,
 * crawlable, cacheable and correct under the back button — and the search page
 * ships no client-side data-fetching library at all.
 *
 * This module is the single place that knows the wire format. Nothing else
 * should read `searchParams` keys by hand.
 */

export const PAGE_SIZE = 12;

/**
 * The deepest page a URL can ask for. Values above it are **clamped**, not reset:
 * `?page=999` used to fall back to page 1 (the schema's `.catch`), so a page past
 * the end showed results while `?page=3` of a two-page set showed an empty state.
 * Clamped, both are simply "past the end", and the page says so.
 */
export const MAX_PAGE = 500;

const TITLE_VALUES = SCHOLAR_TITLES.map((t) => t.value) as [ScholarTitle, ...ScholarTitle[]];

/** Query-string keys, named once so a rename cannot drift between reader and writer. */
export const KEYS = {
  q: 'q',
  city: 'city',
  state: 'state',
  country: 'country',
  title: 'title',
  service: 'service',
  /**
   * The hero's single "Looking for" select. Titles and services share one slug
   * namespace (`categories.ts`), so one key can carry either; `resolve.ts` folds
   * it into `title` / `service` before anything renders.
   */
  category: 'category',
  lang: 'lang',
  experience: 'exp',
  verified: 'verified',
  imamat: 'imamat',
  time: 'time',
  mode: 'mode',
  teaches: 'teaches',
  maslak: 'maslak',
  madhhab: 'madhhab',
  maxRate: 'max',
  ratePeriod: 'per',
  /**
   * The filter panel's budget `<select>`, which carries `"<period>:<amount>"` in
   * one field. With JavaScript, `AutoSubmit` splits it into `per` + `max`; a
   * plain form submit sends it as-is, so the parser accepts it too.
   */
  budget: 'budget',
  minRating: 'rating',
  sort: 'sort',
  page: 'page',
} as const;

export const SORT_OPTIONS = [
  { value: 'relevance', label: 'Most relevant' },
  { value: 'rating', label: 'Highest rated' },
  { value: 'experience', label: 'Most experienced' },
  { value: 'recent', label: 'Recently joined' },
] as const;

export type SortValue = (typeof SORT_OPTIONS)[number]['value'];

/** `?title=hafiz&title=qari` and `?title=hafiz,qari` both mean the same thing. */
function toList(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  const raw = Array.isArray(value) ? value : [value];
  return [
    ...new Set(
      raw
        .flatMap((v) => v.split(','))
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  ];
}

function first(value: string | string[] | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v?.trim() || undefined;
}

/**
 * Deliberately total: unknown or malformed values are dropped rather than
 * rejected. A crawler or a hand-edited URL must never produce a 500 — the worst
 * outcome for a bad filter value is that it is ignored.
 */
const schema = z.object({
  q: z.string().trim().min(1).max(120).optional().catch(undefined),
  city: z.string().trim().max(120).optional().catch(undefined),
  state: z.string().trim().max(120).optional().catch(undefined),
  country: z.string().trim().max(120).optional().catch(undefined),
  titles: z.array(z.enum(TITLE_VALUES)).catch([]),
  services: z.array(z.string().max(60)).max(12).catch([]),
  categories: z.array(z.string().max(60)).max(12).catch([]),
  languages: z.array(z.string().max(10)).max(14).catch([]),
  experience: z.coerce.number().int().min(0).max(60).optional().catch(undefined),
  verified: z.boolean().catch(false),
  // "Can you do Imamat?" — a distinct question from holding the `imam` title,
  // which `titles` already covers. A masjid committee searches on the offer.
  imamat: z.boolean().catch(false),
  times: z
    .array(z.enum(['morning', 'afternoon', 'evening', 'night']))
    .max(4)
    .catch([]),
  mode: z.enum(['online', 'offline']).optional().catch(undefined),
  teaches: z.enum(['male', 'female', 'both']).optional().catch(undefined),
  maslak: z.string().trim().max(40).optional().catch(undefined),
  madhhab: z.string().trim().max(40).optional().catch(undefined),
  maxRate: z.coerce.number().int().min(0).max(100_000_000).optional().catch(undefined),
  ratePeriod: z.enum(['hour', 'session', 'day', 'month', 'event']).optional().catch(undefined),
  minRating: z.coerce.number().min(1).max(5).optional().catch(undefined),
  sort: z.enum(['relevance', 'rating', 'experience', 'recent']).catch('relevance'),
  page: z.coerce
    .number()
    .int()
    .min(1)
    .catch(1)
    .transform((n) => Math.min(n, MAX_PAGE)),
});

export type SearchFilters = z.infer<typeof schema>;

export type RawSearchParams = Record<string, string | string[] | undefined>;

/**
 * `"<period>:<minorUnits>"` → its two halves, or null if either is missing.
 * Validation of each half is the schema's job; this only splits.
 */
export function splitBudget(value: string | undefined): { period: string; amount: string } | null {
  if (!value) return null;
  const [period, amount] = value.split(':');
  return period && amount ? { period, amount } : null;
}

const LEGACY_SERVICE_PREFIX = 'service:';

export function parseSearchParams(params: RawSearchParams): SearchFilters {
  const rawTitles = toList(params[KEYS.title]);
  // The hero used to submit services as `title=service:<slug>`, which this
  // parser dropped. Links of that shape are already out there (shared, bookmarked),
  // so they are read as the service they meant.
  const legacyServices = rawTitles
    .filter((t) => t.startsWith(LEGACY_SERVICE_PREFIX))
    .map((t) => t.slice(LEGACY_SERVICE_PREFIX.length))
    .filter(Boolean);

  // `max` + `per` win when present — they are the canonical form. `budget` only
  // fills in when both are absent, i.e. after an unenhanced form submit.
  const explicitRate = first(params[KEYS.maxRate]) ?? first(params[KEYS.ratePeriod]);
  const budget = explicitRate ? null : splitBudget(first(params[KEYS.budget]));

  return schema.parse({
    q: first(params[KEYS.q]),
    city: first(params[KEYS.city]),
    state: first(params[KEYS.state]),
    country: first(params[KEYS.country]),
    titles: rawTitles.filter((t): t is ScholarTitle =>
      (TITLE_VALUES as readonly string[]).includes(t),
    ),
    services: [...new Set([...toList(params[KEYS.service]), ...legacyServices])],
    categories: toList(params[KEYS.category]),
    languages: toList(params[KEYS.lang]),
    experience: first(params[KEYS.experience]),
    verified: first(params[KEYS.verified]) === '1',
    imamat: first(params[KEYS.imamat]) === '1',
    times: toList(params[KEYS.time]).filter((t) =>
      ['morning', 'afternoon', 'evening', 'night'].includes(t),
    ),
    mode: first(params[KEYS.mode]),
    teaches: first(params[KEYS.teaches]),
    maslak: first(params[KEYS.maslak]),
    madhhab: first(params[KEYS.madhhab]),
    maxRate: first(params[KEYS.maxRate]) ?? budget?.amount,
    ratePeriod: first(params[KEYS.ratePeriod]) ?? budget?.period,
    minRating: first(params[KEYS.minRating]),
    sort: first(params[KEYS.sort]),
    page: first(params[KEYS.page]),
  });
}

/**
 * Serialise filters back to a query string.
 *
 * Defaults are omitted so the canonical URL for an unfiltered search is a bare
 * `/scholars` — otherwise every crawl would see `?sort=relevance&page=1` and
 * treat it as a distinct page.
 */
export function toQueryString(filters: Partial<SearchFilters>): string {
  const sp = new URLSearchParams();

  if (filters.q) sp.set(KEYS.q, filters.q);
  if (filters.city) sp.set(KEYS.city, filters.city);
  if (filters.state) sp.set(KEYS.state, filters.state);
  if (filters.country) sp.set(KEYS.country, filters.country);
  for (const t of filters.titles ?? []) sp.append(KEYS.title, t);
  for (const s of filters.services ?? []) sp.append(KEYS.service, s);
  for (const c of filters.categories ?? []) sp.append(KEYS.category, c);
  for (const l of filters.languages ?? []) sp.append(KEYS.lang, l);
  if (filters.experience) sp.set(KEYS.experience, String(filters.experience));
  if (filters.verified) sp.set(KEYS.verified, '1');
  if (filters.imamat) sp.set(KEYS.imamat, '1');
  for (const t of filters.times ?? []) sp.append(KEYS.time, t);
  if (filters.mode) sp.set(KEYS.mode, filters.mode);
  if (filters.teaches) sp.set(KEYS.teaches, filters.teaches);
  if (filters.maslak) sp.set(KEYS.maslak, filters.maslak);
  if (filters.madhhab) sp.set(KEYS.madhhab, filters.madhhab);
  // Amount and period travel together or not at all — an amount without a
  // period would filter across incomparable units.
  if (filters.maxRate && filters.ratePeriod) {
    sp.set(KEYS.maxRate, String(filters.maxRate));
    sp.set(KEYS.ratePeriod, filters.ratePeriod);
  }
  if (filters.minRating) sp.set(KEYS.minRating, String(filters.minRating));
  if (filters.sort && filters.sort !== 'relevance') sp.set(KEYS.sort, filters.sort);
  if (filters.page && filters.page > 1) sp.set(KEYS.page, String(filters.page));

  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export function buildUrl(pathname: string, filters: Partial<SearchFilters>): string {
  return `${pathname}${toQueryString(filters)}`;
}

/**
 * A filter change must reset pagination. Landing on page 7 of a result set that
 * now has two pages is the classic faceted-search bug.
 */
export function withFilter(filters: SearchFilters, patch: Partial<SearchFilters>): SearchFilters {
  return { ...filters, ...patch, page: 1 };
}

/** Toggle one value inside a multi-select facet. */
export function toggleInList<T extends string>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/**
 * Where "Clear all" goes: every filter **and** the free-text `q` and `city`
 * removed, sort kept.
 *
 * It used to keep `q` and `city`, so "Clear all" next to a "Hyderabad" chip left
 * the visitor in Hyderabad — the control did less than its label, and the chip
 * row it sits in lists both as filters. Sort is kept because it is not a filter:
 * it narrows nothing, never appears as a chip, and the visitor chose it
 * separately in its own control.
 */
export function clearAllHref(filters: SearchFilters): string {
  return buildUrl('/scholars', { ...EMPTY_FILTERS, sort: filters.sort });
}

export function countActiveFilters(f: SearchFilters): number {
  return (
    (f.q ? 1 : 0) +
    (f.city ? 1 : 0) +
    (f.state ? 1 : 0) +
    f.titles.length +
    f.services.length +
    f.categories.length +
    f.languages.length +
    (f.experience ? 1 : 0) +
    (f.verified ? 1 : 0) +
    (f.imamat ? 1 : 0) +
    f.times.length +
    (f.mode ? 1 : 0) +
    (f.teaches ? 1 : 0) +
    (f.maslak ? 1 : 0) +
    (f.madhhab ? 1 : 0) +
    (f.maxRate && f.ratePeriod ? 1 : 0) +
    (f.minRating ? 1 : 0)
  );
}

/**
 * Budget options. Each encodes an amount *and* its period, because the two are
 * only meaningful together. The value is the form-field wire format
 * `"<period>:<minorUnits>"`, split by the filter form before it hits the URL.
 */
export const BUDGET_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'hour:50000', label: 'Up to ₹500 / hour' },
  { value: 'hour:100000', label: 'Up to ₹1,000 / hour' },
  { value: 'hour:200000', label: 'Up to ₹2,000 / hour' },
  { value: 'month:1000000', label: 'Up to ₹10,000 / month' },
  { value: 'month:2000000', label: 'Up to ₹20,000 / month' },
  { value: 'month:4000000', label: 'Up to ₹40,000 / month' },
  { value: 'event:500000', label: 'Up to ₹5,000 / event' },
] as const;

export function budgetValue(f: SearchFilters): string {
  return f.maxRate && f.ratePeriod ? `${f.ratePeriod}:${f.maxRate}` : '';
}

export const EMPTY_FILTERS: SearchFilters = schema.parse({});
