import { cacheLife, cacheTag } from 'next/cache';
import type { ScholarTitle, TimeOfDay, VerificationLevel } from '@/config/site';
import { DEFAULT_TIME_ZONE } from '@/lib/format/date';
import type { RatePeriod } from '@/lib/format/money';
import { publicDb } from '@/lib/supabase/public';
import type { ScholarSummary } from './types';

export type ScholarProfile = {
  id: string;
  slug: string;
  fullName: string;
  avatarUrl: string | null;
  headline: string | null;
  bio: string | null;
  gender: 'male' | 'female' | null;
  maritalStatus: 'single' | 'married' | 'divorced' | 'widowed' | null;
  cityName: string | null;
  stateName: string | null;
  countryName: string | null;
  yearsExperience: number | null;
  canRelocate: boolean;
  teachesOnline: boolean;
  teachesOffline: boolean;
  teachesGender: 'male' | 'female' | 'both';
  maslak: string | null;
  fiqhMadhhab: string | null;
  salaryMinMinor: number | null;
  salaryMaxMinor: number | null;
  salaryCurrency: string;
  salaryPeriod: RatePeriod;
  videoIntroUrl: string | null;
  verificationLevel: VerificationLevel;
  verifiedAt: string | null;
  ratingAvg: number;
  ratingCount: number;
  completedBookings: number;
  responseRate: number | null;
  publishedAt: string | null;
  /** Added in migration 0033 — an offer, distinct from holding the `imam` title. */
  doesImamat: boolean;
  availableTimes: TimeOfDay[];
  highestQualification: string | null;

  titles: ScholarTitle[];
  languages: { name: string; level: string }[];
  services: {
    id: string;
    /** The catalogue id — needed to create a booking against this service. */
    serviceId: number;
    name: string;
    slug: string;
    mode: string;
    teachesGender: string;
    rateMinMinor: number | null;
    rateMaxMinor: number | null;
    ratePeriod: RatePeriod;
    involvesMinors: boolean;
    notes: string | null;
  }[];
  institutions: {
    id: string;
    name: string;
    kind: string | null;
    credential: string | null;
    fromYear: number | null;
    toYear: number | null;
    isRegistryVerified: boolean;
  }[];
  availability: {
    weekday: number;
    startsAt: string;
    endsAt: string;
    mode: string;
    /**
     * The zone the scholar's hours are stated in.
     *
     * `availability_rules.timezone` has existed since 0006 and this query never
     * selected it, so the profile page hardcoded "Times shown in India Standard
     * Time" — presenting a teacher in Dubai or Toronto as keeping Indian hours on
     * the page a parent uses to decide when to ask for a lesson.
     */
    timeZone: string;
  }[];
};

const toNum = (v: number | string | null | undefined): number | null =>
  v === null || v === undefined ? null : typeof v === 'number' ? v : Number(v);

/**
 * A scholar's public profile.
 *
 * The scalar half comes from `scholar_public_profile()`, whose return type
 * cannot contain phone or email — so the contact-gating guarantee (PRD TS-1) is
 * structural here rather than a field this function remembers to omit.
 *
 * Child collections are fetched via PostgREST under RLS, which only exposes
 * them for a `listed` scholar.
 */
export async function getScholarBySlug(slug: string): Promise<ScholarProfile | null> {
  'use cache';
  cacheLife('days');
  cacheTag(`scholar:${slug}`);
  const { data: rows, error } = await publicDb.rpc('scholar_public_profile', { p_slug: slug });

  if (error) {
    if (!/abort/i.test(error.message)) console.error('[getScholarBySlug]', error.message);
    return null;
  }

  const p = (rows as unknown as Record<string, unknown>[] | null)?.[0];
  if (!p) return null;

  const id = p.id as string;

  const [titles, languages, services, institutions, availability] = await Promise.all([
    publicDb.from('scholar_titles').select('title').eq('scholar_id', id),
    publicDb.from('scholar_languages').select('level, languages(name)').eq('scholar_id', id),
    publicDb
      .from('scholar_services')
      .select(
        'id, service_id, mode, teaches_gender, rate_min_minor, rate_max_minor, rate_period, notes, services(name, slug, involves_minors)',
      )
      .eq('scholar_id', id)
      .eq('is_active', true),
    publicDb
      .from('scholar_institutions')
      .select(
        'id, institution_name, kind, credential, from_year, to_year, institutions(is_verified)',
      )
      .eq('scholar_id', id)
      .order('from_year', { ascending: false }),
    publicDb
      .from('availability_rules')
      .select('weekday, starts_at, ends_at, mode, timezone')
      .eq('scholar_id', id)
      .eq('is_active', true)
      .order('weekday'),
  ]);

  return {
    id,
    slug: p.slug as string,
    fullName: p.full_name as string,
    avatarUrl: (p.avatar_url as string) ?? null,
    headline: (p.headline as string) ?? null,
    bio: (p.bio as string) ?? null,
    gender: (p.gender as 'male' | 'female') ?? null,
    maritalStatus: (p.marital_status as ScholarProfile['maritalStatus']) ?? null,
    cityName: (p.city_name as string) ?? null,
    stateName: (p.state_name as string) ?? null,
    countryName: (p.country_name as string) ?? null,
    yearsExperience: toNum(p.years_experience as number),
    canRelocate: Boolean(p.can_relocate),
    teachesOnline: Boolean(p.teaches_online),
    teachesOffline: Boolean(p.teaches_offline),
    teachesGender: p.teaches_gender as 'male' | 'female' | 'both',
    maslak: (p.maslak as string) ?? null,
    fiqhMadhhab: (p.fiqh_madhhab as string) ?? null,
    salaryMinMinor: toNum(p.salary_min_minor as number),
    salaryMaxMinor: toNum(p.salary_max_minor as number),
    salaryCurrency: (p.salary_currency as string) ?? 'INR',
    salaryPeriod: (p.salary_period as RatePeriod) ?? 'month',
    videoIntroUrl: (p.video_intro_url as string) ?? null,
    verificationLevel: p.verification_level as VerificationLevel,
    verifiedAt: (p.verified_at as string) ?? null,
    ratingAvg: toNum(p.rating_avg as number) ?? 0,
    ratingCount: toNum(p.rating_count as number) ?? 0,
    completedBookings: toNum(p.completed_bookings as number) ?? 0,
    responseRate: toNum(p.response_rate as number),
    publishedAt: (p.published_at as string) ?? null,
    doesImamat: Boolean(p.does_imamat),
    availableTimes: (p.available_times as TimeOfDay[] | null) ?? [],
    highestQualification: (p.highest_qualification as string) ?? null,

    titles: (titles.data ?? []).map((t) => t.title as ScholarTitle),
    languages: (languages.data ?? []).map((l) => ({
      name: l.languages?.name ?? '',
      level: l.level,
    })),
    services: (services.data ?? []).map((s) => ({
      id: s.id,
      serviceId: s.service_id,
      name: s.services?.name ?? '',
      slug: s.services?.slug ?? '',
      mode: s.mode,
      teachesGender: s.teaches_gender,
      rateMinMinor: toNum(s.rate_min_minor),
      rateMaxMinor: toNum(s.rate_max_minor),
      ratePeriod: s.rate_period as RatePeriod,
      involvesMinors: s.services?.involves_minors ?? false,
      notes: s.notes,
    })),
    institutions: (institutions.data ?? []).map((i) => ({
      id: i.id,
      name: i.institution_name,
      kind: i.kind,
      credential: i.credential,
      fromYear: i.from_year,
      toYear: i.to_year,
      isRegistryVerified: i.institutions?.is_verified ?? false,
    })),
    availability: (availability.data ?? []).map((a) => ({
      weekday: a.weekday,
      startsAt: a.starts_at,
      endsAt: a.ends_at,
      mode: a.mode,
      // The column is NOT NULL with a default, so this coalesce is belt only.
      timeZone: a.timezone ?? DEFAULT_TIME_ZONE,
    })),
  };
}

export type ScholarReview = {
  id: string;
  rating: number;
  knowledge: number | null;
  punctuality: number | null;
  communication: number | null;
  conduct: number | null;
  title: string | null;
  body: string | null;
  scholarReply: string | null;
  repliedAt: string | null;
  createdAt: string;
  authorName: string;
};

export async function getScholarReviews(scholarId: string, limit = 10): Promise<ScholarReview[]> {
  'use cache';
  cacheLife('hours');
  cacheTag(`reviews:${scholarId}`);
  const { data } = await publicDb
    .from('reviews')
    .select(
      'id, rating, knowledge, punctuality, communication, conduct, title, body, scholar_reply, replied_at, created_at',
    )
    .eq('scholar_id', scholarId)
    .eq('is_hidden', false)
    .order('created_at', { ascending: false })
    .limit(limit);

  return (data ?? []).map((r) => ({
    id: r.id,
    rating: r.rating,
    knowledge: r.knowledge,
    punctuality: r.punctuality,
    communication: r.communication,
    conduct: r.conduct,
    title: r.title,
    body: r.body,
    scholarReply: r.scholar_reply,
    repliedAt: r.replied_at,
    createdAt: r.created_at,
    // Reviewer names come from profiles, which anon cannot read. Until the
    // review-display work in M6 decides how much of a reviewer's identity to
    // show, this stays generic rather than leaking a name by accident.
    authorName: 'Verified booking',
  }));
}

/**
 * Similar scholars: same city first, then the same titles anywhere.
 * Uses the same RPC as search, so the trust ranking is identical — a "similar"
 * list that ordered differently from search would quietly become a second,
 * unaudited ranking surface.
 */
export async function getSimilarScholars(
  scholar: ScholarProfile,
  limit = 3,
): Promise<ScholarSummary[]> {
  'use cache';
  cacheLife('hours');
  cacheTag('scholars', `similar:${scholar.slug}`);
  const { mapSearchRow } = await import('@/features/search/queries');

  const { data } = await publicDb.rpc('search_scholars', {
    p_titles: scholar.titles.length ? scholar.titles : undefined,
    p_limit: limit + 1,
  });

  return ((data ?? []) as unknown as Parameters<typeof mapSearchRow>[0][])
    .map(mapSearchRow)
    .filter((s) => s.id !== scholar.id)
    .slice(0, limit);
}

/** Slugs for `generateStaticParams` — the most-visible profiles get prebuilt. */
export async function getScholarSlugs(limit = 1000): Promise<string[]> {
  'use cache';
  cacheLife('hours');
  cacheTag('scholars');
  const { data } = await publicDb
    .from('scholars')
    .select('slug')
    .eq('status', 'listed')
    .order('rating_count', { ascending: false })
    .limit(limit);

  return (data ?? []).map((s) => s.slug);
}
