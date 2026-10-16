import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { publicDb } from '@/lib/supabase/public';
import type { Database } from '@/types/database';
import {
  ALTERNATIVES_LIMIT,
  browseHref,
  parseDeclineReason,
  rankAlternatives,
  searchPlan,
  type AlternativeScholar,
  type Candidate,
  type CandidateSource,
  type DeclineReasonCode,
} from './alternatives-rank';

/**
 * Other scholars for an enquiry that did not work out — the I/O half.
 *
 * **No new public read path.** Candidates come from `search_scholars()` through
 * the anon `publicDb` client, exactly as the search page and the profile's
 * "similar scholars" do: its return type cannot carry a phone or an email
 * (PRD TS-1), it applies the TS-2 child-safety gate itself, and its ranking is
 * the one `ranking_neutrality.test.sql` audits (PRD TS-4). Everything after that
 * is `rankAlternatives()`, which only regroups.
 *
 * `client` reads the booking and the seeker's other enquiries, and is whichever
 * client may legitimately see them where this runs:
 *   - the seeker's own per-user client on the enquiry page (RLS: their booking)
 *   - the admin client in the decline action and the cron, where the actor is
 *     the scholar or nobody and must not be the one reading the seeker's history
 */

type Client = SupabaseClient<Database>;

export type BookingAlternatives = {
  serviceName: string;
  reason: DeclineReasonCode | null;
  scholars: AlternativeScholar[];
  /** The search page, pre-filtered to the same need. */
  browseHref: string;
};

/** Statuses that mean "this seeker has already asked this scholar for this". */
const ALREADY_ASKED = ['pending', 'accepted', 'confirmed', 'in_progress', 'declined'] as const;

/** Enough headroom that excluded and duplicated rows still leave three. */
const CANDIDATES_PER_SEARCH = 24;

type SearchRow = {
  id: string;
  slug: string;
  full_name: string;
  avatar_url: string | null;
  headline: string | null;
  city_name: string | null;
  verification_level: string;
  verified_at: string | null;
  rating_avg: number | string | null;
  rating_count: number | null;
  teaches_online: boolean;
  teaches_offline: boolean;
  salary_min_minor: number | string | null;
  salary_period: string | null;
};

const toNum = (v: number | string | null | undefined): number | null =>
  v === null || v === undefined ? null : Number(v);

function mapRow(row: SearchRow): AlternativeScholar {
  return {
    id: row.id,
    slug: row.slug,
    fullName: row.full_name,
    avatarUrl: row.avatar_url,
    headline: row.headline,
    cityName: row.city_name,
    verificationLevel: row.verification_level,
    verifiedAt: row.verified_at,
    ratingAvg: toNum(row.rating_avg) ?? 0,
    ratingCount: row.rating_count ?? 0,
    teachesOnline: row.teaches_online,
    teachesOffline: row.teaches_offline,
    salaryMinMinor: toNum(row.salary_min_minor),
    salaryPeriod: row.salary_period,
  };
}

async function searchCandidates(
  source: CandidateSource,
  serviceId: number,
  cityId: number | null,
): Promise<Candidate[]> {
  const { data, error } = await publicDb.rpc('search_scholars', {
    p_service_ids: [serviceId],
    p_sort: 'relevance',
    p_limit: CANDIDATES_PER_SEARCH,
    ...(source === 'city' && cityId !== null
      ? { p_city_id: cityId, p_offline: true }
      : { p_online: true }),
  });
  if (error) {
    console.error('[booking.alternatives] search failed:', error.message);
    return [];
  }
  return ((data ?? []) as unknown as SearchRow[]).map((row) => ({
    scholar: mapRow(row),
    source,
  }));
}

export async function getAlternativesForBooking(
  client: Client,
  bookingId: string,
): Promise<BookingAlternatives | null> {
  const { data: booking, error } = await client
    .from('bookings')
    .select(
      'id, seeker_id, scholar_id, service_id, mode, seeker_city_id, budget_max_minor, rate_period, decline_reason, services(name, slug)',
    )
    .eq('id', bookingId)
    .maybeSingle();

  if (error) console.error('[booking.alternatives] booking read failed:', error.message);
  if (!booking) return null;

  const reason = parseDeclineReason(booking.decline_reason).code;

  // The seeker's own city when we have it; otherwise the declining scholar's,
  // which is where the seeker went looking. An unlisted scholar's row is not
  // readable by the seeker, and then there is simply no local search.
  const [scholarRow, asked] = await Promise.all([
    booking.seeker_city_id === null
      ? client.from('scholars').select('city_id').eq('id', booking.scholar_id).maybeSingle()
      : Promise.resolve({ data: { city_id: booking.seeker_city_id } }),
    client
      .from('bookings')
      .select('scholar_id')
      .eq('seeker_id', booking.seeker_id)
      .eq('service_id', booking.service_id)
      .in('status', [...ALREADY_ASKED]),
  ]);

  const cityId = scholarRow.data?.city_id ?? null;

  const excludeIds = new Set<string>([
    booking.scholar_id,
    booking.seeker_id,
    ...(asked.data ?? []).map((r) => r.scholar_id),
  ]);

  const plan = searchPlan(booking.mode, cityId);
  const [candidates, city] = await Promise.all([
    Promise.all(plan.map((source) => searchCandidates(source, booking.service_id, cityId))),
    plan.includes('city') && cityId !== null
      ? client.from('cities').select('slug').eq('id', cityId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const scholars = rankAlternatives(candidates.flat(), {
    reason,
    budgetMaxMinor: toNum(booking.budget_max_minor),
    // The enquiry form asks for a monthly budget; terms may say otherwise later.
    budgetPeriod: booking.rate_period ?? 'month',
    excludeIds,
    limit: ALTERNATIVES_LIMIT,
  });

  return {
    serviceName: booking.services?.name ?? 'this service',
    reason,
    scholars,
    browseHref: browseHref({
      serviceSlug: booking.services?.slug ?? null,
      mode: booking.mode,
      citySlug: city.data?.slug ?? null,
    }),
  };
}
