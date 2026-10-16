import { cacheLife, cacheTag } from 'next/cache';
import type { VerificationLevel } from '@/config/site';
import type { RatePeriod } from '@/lib/format/money';
import { publicDb } from '@/lib/supabase/public';
import type { ScholarSummary } from '@/features/scholars/types';
import { findTitleCategory, type CategoryRef } from './categories';
import { resolveSearchFilters, type ResolvedSearch } from './resolve';
import { PAGE_SIZE, type SearchFilters } from './search-params';

/**
 * The catalogue: every service and language, plus the states list.
 *
 * Small, near-static, and needed both to render the filter UI and to translate
 * user-facing slugs into the integer ids the RPC expects. Fetching it once and
 * caching for a day beats a lookup per filter.
 */
export type Catalogue = {
  services: { id: number; slug: string; name: string; category: string; involvesMinors: boolean }[];
  languages: { id: number; code: string; name: string }[];
  states: { id: number; slug: string; name: string }[];
};

export async function getCatalogue(): Promise<Catalogue> {
  'use cache';
  cacheLife('days');
  cacheTag('catalogue');
  const [services, languages, states] = await Promise.all([
    publicDb
      .from('services')
      .select('id, slug, name, category, involves_minors')
      .eq('is_active', true)
      .order('sort_order'),
    publicDb.from('languages').select('id, code, name').order('name'),
    publicDb.from('states').select('id, slug, name').eq('is_active', true).order('name'),
  ]);

  return {
    services: (services.data ?? []).map((s) => ({
      id: s.id,
      slug: s.slug,
      name: s.name,
      category: s.category,
      involvesMinors: s.involves_minors,
    })),
    languages: languages.data ?? [],
    states: states.data ?? [],
  };
}

export type CityRef = {
  id: number;
  name: string;
  slug: string;
  stateName: string;
  stateSlug: string;
  countrySlug: string;
  scholarCount: number;
};

export async function getCityBySlug(slug: string): Promise<CityRef | null> {
  'use cache';
  cacheLife('days');
  cacheTag('cities', `city:${slug}`);
  const { data } = await publicDb
    .from('cities')
    .select('id, name, slug, scholar_count, states(name, slug), countries(slug)')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();

  if (!data) return null;

  return {
    id: data.id,
    name: data.name,
    slug: data.slug,
    stateName: data.states?.name ?? '',
    stateSlug: data.states?.slug ?? '',
    countrySlug: data.countries?.slug ?? 'india',
    scholarCount: data.scholar_count,
  };
}

export async function getAllCities(limit = 500): Promise<CityRef[]> {
  'use cache';
  cacheLife('days');
  cacheTag('cities');
  const { data } = await publicDb
    .from('cities')
    .select('id, name, slug, scholar_count, states(name, slug), countries(slug)')
    .eq('is_active', true)
    .order('scholar_count', { ascending: false })
    .limit(limit);

  return (data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    stateName: c.states?.name ?? '',
    stateSlug: c.states?.slug ?? '',
    countrySlug: c.countries?.slug ?? 'india',
    scholarCount: c.scholar_count,
  }));
}

type SearchRow = {
  id: string;
  slug: string;
  full_name: string;
  avatar_url: string | null;
  headline: string | null;
  city_name: string | null;
  state_name: string | null;
  titles: string[] | null;
  languages: string[] | null;
  years_experience: number | null;
  rating_avg: number | string;
  rating_count: number;
  verification_level: string;
  verified_at: string | null;
  teaches_online: boolean;
  teaches_offline: boolean;
  salary_min_minor: number | string | null;
  salary_max_minor: number | string | null;
  salary_currency: string;
  salary_period: string;
  is_featured: boolean;
  total_count: number | string;
};

const toNum = (v: number | string | null | undefined): number | null =>
  v === null || v === undefined ? null : typeof v === 'number' ? v : Number(v);

export function mapSearchRow(row: SearchRow): ScholarSummary {
  return {
    id: row.id,
    slug: row.slug,
    fullName: row.full_name,
    avatarUrl: row.avatar_url,
    headline: row.headline,
    cityName: row.city_name,
    stateName: row.state_name,
    titles: (row.titles ?? []) as ScholarSummary['titles'],
    languages: row.languages ?? [],
    yearsExperience: row.years_experience,
    ratingAvg: toNum(row.rating_avg) ?? 0,
    ratingCount: row.rating_count,
    verificationLevel: row.verification_level as VerificationLevel,
    verifiedAt: row.verified_at,
    teachesOnline: row.teaches_online,
    teachesOffline: row.teaches_offline,
    salaryMinMinor: toNum(row.salary_min_minor),
    salaryMaxMinor: toNum(row.salary_max_minor),
    salaryCurrency: row.salary_currency,
    salaryPeriod: row.salary_period as RatePeriod,
    isFeatured: row.is_featured,
  };
}

export type SearchResult = {
  items: ScholarSummary[];
  total: number;
  page: number;
  pageCount: number;
};

export type ResolvedLocationSearch = ResolvedSearch<CityRef>;

/**
 * Enough cities to cover every active one. `getAllCities` is cached per
 * argument, so this is one shared entry rather than a read per search.
 */
const CITY_LOOKUP_LIMIT = 2000;

/**
 * Resolve the URL's filters against the catalogue and the city list — free-text
 * city or state, `category=`, unknown slugs. See `resolve.ts` for the rules.
 *
 * Both reads are `'use cache'`, and the city list is only fetched when there is
 * a `city` value to match.
 */
export async function resolveSearch(
  filters: SearchFilters,
  catalogue?: Catalogue,
): Promise<ResolvedLocationSearch> {
  const [cat, cities] = await Promise.all([
    catalogue ?? getCatalogue(),
    filters.city ? getAllCities(CITY_LOOKUP_LIMIT) : Promise.resolve([] as CityRef[]),
  ]);
  return resolveSearchFilters(filters, cat, cities);
}

/**
 * One RPC call for the whole filter set.
 *
 * NOT a Cache Component: the result depends on `searchParams`, which is runtime
 * data. Callers must render this inside <Suspense> — the static shell ships
 * immediately and results stream in (ADR-001).
 *
 * Slug → id translation happens here rather than in the URL so that links stay
 * human-readable and stable across a database reseed.
 */
export async function searchScholars(
  /**
   * Already resolved, rather than resolved here. `SearchResults` needs the
   * resolution itself — for the heading, the chips and the "not found" notice —
   * so resolving again inside this function would be a second identical pass.
   */
  resolved: ResolvedLocationSearch,
  /**
   * Passed in rather than fetched here. `SearchResults` already awaits
   * `getCatalogue()` for the filter panel, so fetching it again inside this
   * function was a second identical read on every request.
   */
  catalogue: Catalogue,
): Promise<SearchResult> {
  const { filters, city, state } = resolved;

  const serviceIds = filters.services
    .map((slug) => catalogue.services.find((s) => s.slug === slug)?.id)
    .filter((id): id is number => id !== undefined);

  const languageIds = filters.languages
    .map((code) => catalogue.languages.find((l) => l.code === code)?.id)
    .filter((id): id is number => id !== undefined);

  const args = {
    p_query: filters.q ?? undefined,
    p_city_id: city?.id ?? undefined,
    p_state_id: state?.id ?? undefined,
    p_titles: filters.titles.length ? filters.titles : undefined,
    p_service_ids: serviceIds.length ? serviceIds : undefined,
    p_language_ids: languageIds.length ? languageIds : undefined,
    p_min_experience: filters.experience ?? undefined,
    p_verified_only: filters.verified,
    p_imamat_only: filters.imamat,
    // Absent rather than empty: an empty array would filter to scholars whose
    // `available_times` overlaps nothing, which is nobody.
    p_times: filters.times.length ? filters.times : undefined,
    // `mode=online` means "must teach online"; it does not mean "online only",
    // so a scholar who does both still matches. Leaving the other flag null
    // rather than false is what makes that true.
    p_online: filters.mode === 'online' ? true : undefined,
    p_offline: filters.mode === 'offline' ? true : undefined,
    p_teaches_gender: filters.teaches ?? undefined,
    p_maslak: filters.maslak ?? undefined,
    p_madhhab: filters.madhhab ?? undefined,
    // Both or neither — see BUDGET_OPTIONS.
    p_salary_max_minor: filters.ratePeriod ? (filters.maxRate ?? undefined) : undefined,
    p_salary_period: filters.maxRate ? (filters.ratePeriod ?? undefined) : undefined,
    p_min_rating: filters.minRating ?? undefined,
    p_sort: filters.sort,
  };

  const { data, error } = await publicDb.rpc('search_scholars', {
    ...args,
    p_limit: PAGE_SIZE,
    p_offset: (filters.page - 1) * PAGE_SIZE,
  });

  if (error) {
    // An aborted request means React discarded this render (the user navigated,
    // or the connection closed). The result is thrown away either way, so
    // logging it would bury real failures under routine noise.
    if (!/abort/i.test(error.message)) {
      console.error('[searchScholars]', error.message);
    }
    return { items: [], total: 0, page: filters.page, pageCount: 0 };
  }

  const rows = (data ?? []) as unknown as SearchRow[];
  // total_count is a window function over the filtered set, so it is identical
  // on every row — and absent when there are none.
  let total = rows.length > 0 ? (toNum(rows[0]!.total_count) ?? 0) : 0;

  /*
    A page past the end returns no rows, so it carries no window count either —
    and `?page=2` of an eight-result search used to report "0 scholars" and the
    no-results recovery screen, for a search that has eight. Ask once more for
    the first row, which carries the true total. Only this path pays for it: a
    page past the end is a stale link or a hand-edited URL.
  */
  if (rows.length === 0 && filters.page > 1) {
    const probe = await publicDb.rpc('search_scholars', { ...args, p_limit: 1, p_offset: 0 });
    const first = ((probe.data ?? []) as unknown as SearchRow[])[0];
    total = first ? (toNum(first.total_count) ?? 0) : 0;
  }

  return {
    items: rows.map(mapSearchRow),
    total,
    page: filters.page,
    pageCount: Math.ceil(total / PAGE_SIZE),
  };
}

/**
 * Scholars in one city — a **cacheable** listing, unlike `searchScholars`.
 *
 * The city page's query is fully determined by its route params, so nothing
 * about it is runtime data. Calling `searchScholars` there would make the whole
 * page uncacheable and block prerendering (Cache Components rejects it outright,
 * which is how this was caught). Tagged `city:<slug>` so publishing or unlisting
 * a profile invalidates exactly the city pages it affects.
 */
export async function getScholarsByCity(citySlug: string, limit = 12): Promise<SearchResult> {
  'use cache';
  cacheLife('hours');
  cacheTag('scholars', `city:${citySlug}`);
  const city = await getCityBySlug(citySlug);
  if (!city) return { items: [], total: 0, page: 1, pageCount: 0 };

  const { data, error } = await publicDb.rpc('search_scholars', {
    p_city_id: city.id,
    p_sort: 'relevance',
    p_limit: limit,
  });

  if (error) {
    if (!/abort/i.test(error.message)) console.error('[getScholarsByCity]', error.message);
    return { items: [], total: 0, page: 1, pageCount: 0 };
  }

  const rows = (data ?? []) as unknown as SearchRow[];
  const total = rows.length > 0 ? (toNum(rows[0]!.total_count) ?? 0) : 0;

  return { items: rows.map(mapSearchRow), total, page: 1, pageCount: Math.ceil(total / limit) };
}

/**
 * Resolve a `[category]` URL segment to something the page can render.
 *
 * Titles are code-side (`config/site`); services come from the cached catalogue,
 * so a service the admin deactivates stops resolving without a deploy. Title
 * first: the two namespaces are asserted disjoint in
 * `supabase/tests/taxonomy.test.sql`, and a fixed order means that if the
 * assertion is ever bypassed the behaviour is still deterministic rather than
 * dependent on which read finished first.
 */
export async function resolveCategory(slug: string): Promise<CategoryRef | null> {
  const title = findTitleCategory(slug);
  if (title) return title;

  const { services } = await getCatalogue();
  const service = services.find((s) => s.slug === slug);
  if (!service) return null;

  return {
    kind: 'service',
    slug: service.slug,
    label: service.name,
    description: '',
    involvesMinors: service.involvesMinors,
  };
}

/**
 * Scholars in one city holding one title, or offering one service.
 *
 * Cacheable for the same reason `getScholarsByCity` is: the query is fully
 * determined by route params, so nothing here is runtime data. Same
 * `search_scholars()` RPC, therefore the same trust ranking — a city×category page
 * that ordered differently from search would be a second, unaudited ranking
 * surface, and PRD TS-4 (maslak and madhhab are filters, never inputs to ranking)
 * is asserted against that one function.
 *
 * Tagged `city:<slug>` as well as `scholars`, so publishing or unlisting a profile
 * already invalidates these pages — `setSuspension` and the publish toggle need no
 * new tag.
 */
export async function getScholarsByCityAndCategory(
  citySlug: string,
  category: CategoryRef,
  limit = 12,
): Promise<SearchResult> {
  'use cache';
  cacheLife('hours');
  cacheTag('scholars', `city:${citySlug}`);

  const city = await getCityBySlug(citySlug);
  if (!city) return { items: [], total: 0, page: 1, pageCount: 0 };

  let serviceId: number | undefined;
  if (category.kind === 'service') {
    const { services } = await getCatalogue();
    serviceId = services.find((s) => s.slug === category.slug)?.id;
    // The category resolved from the catalogue, so this cannot normally miss; if
    // it does, filtering on nothing would silently show every scholar in the city
    // under a category heading, which is worse than an empty page.
    if (serviceId === undefined) return { items: [], total: 0, page: 1, pageCount: 0 };
  }

  const { data, error } = await publicDb.rpc('search_scholars', {
    p_city_id: city.id,
    p_titles: category.kind === 'title' ? [category.slug] : undefined,
    p_service_ids: serviceId !== undefined ? [serviceId] : undefined,
    p_sort: 'relevance',
    p_limit: limit,
  });

  if (error) {
    if (!/abort/i.test(error.message)) {
      console.error('[getScholarsByCityAndCategory]', error.message);
    }
    return { items: [], total: 0, page: 1, pageCount: 0 };
  }

  const rows = (data ?? []) as unknown as SearchRow[];
  const total = rows.length > 0 ? (toNum(rows[0]!.total_count) ?? 0) : 0;

  return { items: rows.map(mapSearchRow), total, page: 1, pageCount: Math.ceil(total / limit) };
}

export type CityCategoryPair = {
  countrySlug: string;
  stateSlug: string;
  citySlug: string;
  categorySlug: string;
};

/**
 * Every city×category combination that actually has a listed scholar.
 *
 * Used by `generateStaticParams` and by the sitemap, so the two cannot disagree
 * about which pages exist. **Only pairs with inventory**, deliberately: the cross
 * product is ~40 cities × 20 categories, and prebuilding 800 pages of which 780
 * say "nobody yet" would both bloat the build and teach a crawler to expect thin
 * content from the section of the site the PRD calls the entire SEO moat. Any
 * other combination still renders on first request with a real empty state —
 * `dynamicParams` defaults to true.
 *
 * Reads the existing public path: `scholars` under RLS (which only exposes
 * `listed` rows) with its title and service children embedded, exactly as
 * `getScholarSlugs` and `getScholarBySlug` already do. No new table-level read
 * path, no new policy.
 */
export async function getCityCategoryPairs(limit = 2000): Promise<CityCategoryPair[]> {
  'use cache';
  cacheLife('hours');
  cacheTag('scholars', 'cities');

  const [cities, { data }] = await Promise.all([
    getAllCities(500),
    publicDb
      .from('scholars')
      .select('city_id, scholar_titles(title), scholar_services(is_active, services(slug))')
      .eq('status', 'listed')
      .not('city_id', 'is', null)
      .limit(limit),
  ]);

  const cityById = new Map(cities.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const pairs: CityCategoryPair[] = [];

  for (const scholar of data ?? []) {
    const city = scholar.city_id === null ? undefined : cityById.get(scholar.city_id);
    // A city that is no longer `is_active` has no page, so it must not appear here.
    if (!city) continue;

    const categories = [
      ...(scholar.scholar_titles ?? []).map((t) => t.title as string),
      ...(scholar.scholar_services ?? [])
        .filter((s) => s.is_active)
        .map((s) => s.services?.slug)
        .filter((slug): slug is string => Boolean(slug)),
    ];

    for (const categorySlug of categories) {
      const key = `${city.slug}/${categorySlug}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push({
        countrySlug: city.countrySlug,
        stateSlug: city.stateSlug,
        citySlug: city.slug,
        categorySlug,
      });
    }
  }

  return pairs;
}

/**
 * Count for a hypothetical filter change — powers the "widen to 50km" and
 * "switch to online" recovery actions on an empty result set. Showing a
 * recovery action that leads to another empty page is worse than showing none,
 * so the count is fetched before the suggestion is offered.
 */
export async function countScholars(filters: SearchFilters): Promise<number> {
  const catalogue = await getCatalogue();
  const resolved = await resolveSearch({ ...filters, page: 1 }, catalogue);
  const { total } = await searchScholars(resolved, catalogue);
  return total;
}
