import { cacheLife, cacheTag } from 'next/cache';
import type { RatePeriod } from '@/lib/format/money';
import { publicDb } from '@/lib/supabase/public';
import type { VerificationLevel } from '@/config/site';
import type { CitySummary, PlatformStats, ScholarSummary, Testimonial } from './types';

/**
 * Public read path for scholar data.
 *
 * Every function is a Cache Component (`'use cache'`) with an explicit tag, so a
 * profile edit invalidates exactly the entries mentioning it via
 * `updateTag('scholar:<slug>')` rather than blowing the whole tree (ADR-001).
 *
 * These use the cookie-free `publicDb` client: a `use cache` function cannot
 * read cookies, and this data is identical for every visitor so it does not need
 * a session. RLS still applies — the client carries the anon key.
 *
 * The mapping from row to view-model lives here and only here. Components never
 * see a raw row (docs/07 reuse rule 2), so a schema change stops at this file.
 */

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
};

/**
 * bigint and numeric arrive from PostgREST as strings — JavaScript numbers
 * cannot hold the full bigint range, so the driver refuses to guess. Our money
 * values are minor units well inside Number.MAX_SAFE_INTEGER, so the conversion
 * is safe here and deliberate.
 */
const toNum = (v: number | string | null | undefined): number | null =>
  v === null || v === undefined ? null : typeof v === 'number' ? v : Number(v);

function mapScholar(row: SearchRow): ScholarSummary {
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

export async function getFeaturedScholars(limit = 6): Promise<ScholarSummary[]> {
  'use cache';
  cacheLife('hours');
  cacheTag('scholars', 'featured');
  const { data, error } = await publicDb.rpc('search_scholars', {
    p_sort: 'relevance',
    p_limit: limit,
  });

  if (error) {
    // A failed marketing query must not take the home page down. Log and render
    // the section empty; FeaturedScholars returns null when the list is empty.
    console.error('[getFeaturedScholars]', error.message);
    return [];
  }

  return (data as unknown as SearchRow[]).map(mapScholar);
}

export async function getPopularCities(limit = 8): Promise<CitySummary[]> {
  'use cache';
  cacheLife('days');
  cacheTag('cities');
  const { data, error } = await publicDb
    .from('cities')
    .select('id, name, slug, scholar_count, states(name, slug), countries(slug)')
    .gt('scholar_count', 0)
    .order('scholar_count', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('[getPopularCities]', error.message);
    return [];
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    stateName: row.states?.name ?? '',
    stateSlug: row.states?.slug ?? '',
    countrySlug: row.countries?.slug ?? 'india',
    scholarCount: row.scholar_count,
  }));
}

export async function getPlatformStats(): Promise<PlatformStats> {
  'use cache';
  cacheLife('hours');
  cacheTag('stats');
  // Independent counts, issued concurrently. `head: true` fetches the count
  // without transferring any rows.
  const [verified, cities, services, languages, ratings] = await Promise.all([
    publicDb
      .from('scholars')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'listed')
      .in('verification_level', ['document_verified', 'institution_endorsed']),
    publicDb.from('cities').select('id', { count: 'exact', head: true }).gt('scholar_count', 0),
    publicDb.from('services').select('id', { count: 'exact', head: true }).eq('is_active', true),
    publicDb.from('languages').select('id', { count: 'exact', head: true }),
    publicDb.from('scholars').select('rating_avg').eq('status', 'listed').gt('rating_count', 0),
  ]);

  const rated = (ratings.data ?? []).map((r) => toNum(r.rating_avg) ?? 0);
  const averageRating =
    rated.length > 0 ? Math.round((rated.reduce((a, b) => a + b, 0) / rated.length) * 10) / 10 : 0;

  return {
    verifiedScholars: verified.count ?? 0,
    cities: cities.count ?? 0,
    services: services.count ?? 0,
    languages: languages.count ?? 0,
    averageRating,
    ratedScholars: rated.length,
  };
}

export async function getTestimonials(limit = 3): Promise<Testimonial[]> {
  'use cache';
  cacheLife('days');
  cacheTag('testimonials');
  const { data, error } = await publicDb
    .from('testimonials')
    .select('id, quote, author_name, author_role, author_city, rating')
    .eq('is_published', true)
    .order('sort_order')
    .limit(limit);

  if (error) {
    console.error('[getTestimonials]', error.message);
    return [];
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    quote: row.quote,
    authorName: row.author_name,
    authorRole: row.author_role ?? '',
    authorCity: row.author_city ?? '',
    rating: row.rating ?? 5,
  }));
}
