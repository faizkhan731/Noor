import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { RatePeriod } from '@/lib/format/money';
import type { NeedType, RequestAudience, TimeOfDay } from '@/config/site';

/**
 * Reads for the request rail.
 *
 * Two audiences, two paths, and the difference is the whole point:
 *
 *   · A **seeker** reads their own rows straight off `requests` through RLS,
 *     with every column, because it is their data.
 *   · A **scholar** reads `browse_requests()` / `request_detail()`, whose
 *     composite return type has nowhere to put a seeker id, a phone number or a
 *     street address (migration 0032).
 *
 * Nothing here is cached. A board that shows a request filled yesterday wastes
 * the one application a scholar was going to spend today.
 */

export type RequestCard = {
  id: string;
  reference: string;
  title: string;
  audience: RequestAudience;
  mode: 'online' | 'offline' | 'both';
  times: TimeOfDay[];
  desiredTitles: string[];
  learnerCount: number | null;
  learnerGender: 'male' | 'female' | 'both' | null;
  cityName: string | null;
  stateName: string | null;
  countryName: string | null;
  budgetMinMinor: number | null;
  budgetMaxMinor: number | null;
  budgetCurrency: string;
  budgetPeriod: RatePeriod;
  notes: string | null;
  serviceSlugs: string[];
  serviceNames: string[];
  applicationCount: number;
  hasApplied: boolean;
  createdAt: string;
  expiresAt: string;
};

export type OwnRequest = RequestCard & {
  status: 'open' | 'paused' | 'fulfilled' | 'expired' | 'withdrawn';
  /**
   * When staff took it off the board (migration 0046), or null. Orthogonal to
   * `status`: a removed request is invisible to teachers whatever its status.
   * The reason is deliberately not on the row — see the migration header.
   */
  removedAt: string | null;
  notesRedacted: boolean;
  cityId: number | null;
  needs: NeedType[];
};

export type ApplicationView = {
  id: string;
  requestId: string;
  requestTitle: string;
  /** Staff took the request off the board. Only known on the scholar's side. */
  requestRemoved?: boolean;
  status: 'sent' | 'shortlisted' | 'declined' | 'withdrawn';
  pitch: string;
  pitchRedacted: boolean;
  quotedAmountMinor: number | null;
  quotedCurrency: string;
  quotedPeriod: RatePeriod | null;
  createdAt: string;
  conversationId: string | null;
  /** The other party's display name, via `application_counterparty_names()`. */
  counterpartyName: string;
  /** Only populated for the seeker's view of an applicant. */
  scholarSlug?: string | null;
  scholarId?: string;
  /**
   * A service this request asked for that the scholar actively offers — what the
   * seeker's "Send enquiry" pre-selects. Seeker's view only; null when nothing
   * overlaps, and the enquiry form then falls back to its own default.
   */
  matchingServiceId?: number | null;
};

// PostgREST returns bigint as a string once it exceeds the safe integer range,
// and as a number below it. Normalising here keeps every consumer from having
// to know that.
const toNum = (v: number | string | null | undefined): number | null =>
  v === null || v === undefined ? null : Math.round(Number(v));

type CardRow = {
  id: string;
  reference: string;
  title: string;
  audience: string;
  mode: string;
  times: string[] | null;
  desired_titles: string[] | null;
  learner_count: number | null;
  learner_gender: string | null;
  city_name: string | null;
  state_name: string | null;
  country_name: string | null;
  budget_min_minor: number | string | null;
  budget_max_minor: number | string | null;
  budget_currency: string;
  budget_period: string;
  notes: string | null;
  service_slugs: string[] | null;
  service_names: string[] | null;
  application_count: number;
  has_applied: boolean;
  created_at: string;
  expires_at: string;
  total_count?: number | string;
};

function mapCard(row: CardRow): RequestCard {
  return {
    id: row.id,
    reference: row.reference,
    title: row.title,
    audience: row.audience as RequestAudience,
    mode: row.mode as RequestCard['mode'],
    times: (row.times ?? []) as TimeOfDay[],
    desiredTitles: row.desired_titles ?? [],
    learnerCount: row.learner_count,
    learnerGender: row.learner_gender as RequestCard['learnerGender'],
    cityName: row.city_name,
    stateName: row.state_name,
    countryName: row.country_name,
    budgetMinMinor: toNum(row.budget_min_minor),
    budgetMaxMinor: toNum(row.budget_max_minor),
    budgetCurrency: row.budget_currency,
    budgetPeriod: row.budget_period as RatePeriod,
    notes: row.notes,
    serviceSlugs: row.service_slugs ?? [],
    serviceNames: row.service_names ?? [],
    applicationCount: row.application_count,
    hasApplied: row.has_applied,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

export type BoardFilters = {
  q?: string;
  city?: string;
  state?: string;
  services?: string[];
  mode?: 'online' | 'offline' | 'both';
  times?: TimeOfDay[];
  audience?: RequestAudience;
  page: number;
};

export const BOARD_PAGE_SIZE = 12;

/** The scholar-facing board. Anonymised by construction — see migration 0032. */
export async function browseRequests(
  filters: BoardFilters,
): Promise<{ items: RequestCard[]; total: number }> {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('browse_requests', {
    p_q: filters.q ?? undefined,
    p_city: filters.city ?? undefined,
    p_state: filters.state ?? undefined,
    p_services: filters.services?.length ? filters.services : undefined,
    p_mode: filters.mode ?? undefined,
    p_times: filters.times?.length ? filters.times : undefined,
    p_audience: filters.audience ?? undefined,
    p_limit: BOARD_PAGE_SIZE,
    p_offset: (filters.page - 1) * BOARD_PAGE_SIZE,
  });

  if (error) {
    console.error('[browseRequests]', error.message);
    return { items: [], total: 0 };
  }

  const rows = (data ?? []) as unknown as CardRow[];
  return {
    items: rows.map(mapCard),
    // Every row carries the same window count; zero rows means zero matches.
    total: rows.length > 0 ? Number(rows[0]!.total_count ?? 0) : 0,
  };
}

export async function getRequestCard(id: string): Promise<RequestCard | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('request_detail', { p_id: id });

  if (error) {
    console.error('[getRequestCard]', error.message);
    return null;
  }
  // A composite-returning function yields a row of all-nulls rather than no row
  // when nothing matched, so the id is the emptiness check.
  const row = data as unknown as CardRow | null;
  return row?.id ? mapCard(row) : null;
}

const OWN_SELECT = `
  id, reference, title, audience, mode, times, desired_titles, learner_count,
  learner_gender, city_id, budget_min_minor, budget_max_minor, budget_currency,
  budget_period, notes, notes_redacted, status, removed_at, application_count, created_at, expires_at,
  cities(name), states(name), countries(name),
  request_services(services(slug, name))
`;

type OwnRow = {
  id: string;
  reference: string;
  title: string;
  audience: string;
  mode: string;
  times: string[] | null;
  desired_titles: string[] | null;
  learner_count: number | null;
  learner_gender: string | null;
  city_id: number | null;
  budget_min_minor: number | string | null;
  budget_max_minor: number | string | null;
  budget_currency: string;
  budget_period: string;
  notes: string | null;
  notes_redacted: boolean;
  status: string;
  removed_at: string | null;
  application_count: number;
  created_at: string;
  expires_at: string;
  cities: { name: string } | null;
  states: { name: string } | null;
  countries: { name: string } | null;
  request_services: { services: { slug: string; name: string } | null }[];
};

function mapOwn(row: OwnRow): OwnRequest {
  const services = row.request_services.map((rs) => rs.services).filter((s) => s !== null);
  return {
    ...mapCard({
      ...row,
      city_name: row.cities?.name ?? null,
      state_name: row.states?.name ?? null,
      country_name: row.countries?.name ?? null,
      service_slugs: services.map((s) => s.slug),
      service_names: services.map((s) => s.name),
      // The author has, by definition, not applied to their own request.
      has_applied: false,
    }),
    status: row.status as OwnRequest['status'],
    removedAt: row.removed_at,
    notesRedacted: row.notes_redacted,
    cityId: row.city_id,
    needs: services.map((s) => s.slug) as NeedType[],
  };
}

export async function getMyRequests(userId: string): Promise<OwnRequest[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('requests')
    .select(OWN_SELECT)
    .eq('seeker_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[getMyRequests]', error.message);
    return [];
  }
  return (data as unknown as OwnRow[]).map(mapOwn);
}

export async function getMyRequest(id: string): Promise<OwnRequest | null> {
  const supabase = await createClient();
  // RLS scopes this to the owner and staff, so a wrong id returns nothing
  // rather than confirming that it exists.
  const { data } = await supabase.from('requests').select(OWN_SELECT).eq('id', id).maybeSingle();
  return data ? mapOwn(data as unknown as OwnRow) : null;
}

/**
 * Display names on this rail.
 *
 * The same shape as `booking_counterparty_names()` and for the same reason.
 *
 * `profiles_select_self` is `id = (select auth.uid()) or public.is_staff()` — self
 * **plus staff** (measured; this comment used to say self-only). Neither the poster
 * of a request nor an applicant is staff with respect to the other, so an embed
 * silently resolves to null and every applicant renders as "Someone".
 *
 * The fix is never to widen that policy. A *relationship-scoped* read would expose
 * `phone`, `date_of_birth` and `address_line` to anyone who applied to a request —
 * which is precisely the disclosure PRD TS-1 gates behind acceptance. So the name
 * comes from a `security definer` function whose return type cannot express those
 * columns. A failure here degrades to unnamed rows rather than to no rows.
 */
async function counterpartyNames(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Map<string, string>> {
  const { data, error } = await supabase.rpc('application_counterparty_names');
  if (error) {
    console.error('[application counterpartyNames]', error.message);
    return new Map();
  }
  return new Map(
    (data ?? [])
      .filter((r): r is { user_id: string; display_name: string } => Boolean(r.display_name))
      .map((r) => [r.user_id, r.display_name]),
  );
}

/*
  `requests(title, seeker_id)` is embedded here on purpose and is null for a
  scholar — `requests` is owner-read-only under RLS (0032), which is correct,
  because the row carries `seeker_id`.

  The seeker's view of their own applicants gets a real object; the scholar's
  view of their own applications gets null, and fills the title in from
  `my_application_requests()` instead (migration 0034). Both paths are below.
*/
const APPLICATION_SELECT = `
  id, request_id, scholar_id, status, pitch, pitch_redacted,
  quoted_amount_minor, quoted_currency, quoted_period, created_at,
  requests(title, seeker_id),
  scholars(slug),
  conversations(id)
`;

type ApplicationRow = {
  id: string;
  request_id: string;
  scholar_id: string;
  status: string;
  pitch: string;
  pitch_redacted: boolean;
  quoted_amount_minor: number | string | null;
  quoted_currency: string;
  quoted_period: string | null;
  created_at: string;
  requests: { title: string; seeker_id: string } | null;
  scholars: { slug: string } | null;
  conversations: { id: string }[] | { id: string } | null;
};

function conversationId(row: ApplicationRow): string | null {
  const c = row.conversations;
  if (!c) return null;
  return Array.isArray(c) ? (c[0]?.id ?? null) : c.id;
}

function mapApplication(row: ApplicationRow, names: Map<string, string>, viewerId: string) {
  // The counterparty is whichever side the viewer is not. Only the seeker's side
  // resolves here — for a scholar `requests` is null under RLS, so
  // `getMyApplications()` overrides the name from `conversation_counterparties()`.
  const otherId = row.scholar_id === viewerId ? (row.requests?.seeker_id ?? '') : row.scholar_id;
  return {
    id: row.id,
    requestId: row.request_id,
    requestTitle: row.requests?.title ?? 'Request',
    status: row.status as ApplicationView['status'],
    pitch: row.pitch,
    pitchRedacted: row.pitch_redacted,
    quotedAmountMinor: toNum(row.quoted_amount_minor),
    quotedCurrency: row.quoted_currency,
    quotedPeriod: (row.quoted_period as RatePeriod) ?? null,
    createdAt: row.created_at,
    conversationId: conversationId(row),
    counterpartyName: names.get(otherId) ?? 'Someone',
    scholarSlug: row.scholars?.slug ?? null,
    scholarId: row.scholar_id,
  } satisfies ApplicationView;
}

/** Everything this scholar has pitched for. */
export async function getMyApplications(userId: string): Promise<ApplicationView[]> {
  const supabase = await createClient();
  const [{ data, error }, { data: counterparties }, { data: titles }] = await Promise.all([
    supabase
      .from('request_applications')
      .select(APPLICATION_SELECT)
      .eq('scholar_id', userId)
      .order('created_at', { ascending: false }),
    // The seeker's name, keyed by the application's conversation. A scholar
    // cannot key `application_counterparty_names()` by seeker: `requests` is
    // owner-read-only, so `requests.seeker_id` is null here and every row read
    // "Message Someone". `conversation_counterparties()` (0040) never returns
    // the seeker's id at all, which keeps the 0034 position intact.
    supabase.rpc('conversation_counterparties'),
    // The titles the embed above cannot return. One round trip for the whole
    // list rather than one per row.
    supabase.rpc('my_application_requests'),
  ]);

  if (error) {
    console.error('[getMyApplications]', error.message);
    return [];
  }

  const titleFor = new Map((titles ?? []).map((t) => [t.application_id, t.title]));
  // Taken off the board by staff (0046). The scholar is told it is no longer
  // available — never why — and the reply itself is left exactly as it was.
  const removedFor = new Map((titles ?? []).map((t) => [t.application_id, t.removed]));

  const nameByConversation = new Map(
    (counterparties ?? [])
      .filter((c) => Boolean(c.display_name))
      .map((c) => [c.conversation_id, c.display_name]),
  );

  return (data as unknown as ApplicationRow[]).map((r) => {
    const conversation = conversationId(r);
    return {
      ...mapApplication(r, new Map(), userId),
      requestTitle: titleFor.get(r.id) ?? r.requests?.title ?? 'Request',
      requestRemoved: removedFor.get(r.id) ?? false,
      counterpartyName: (conversation && nameByConversation.get(conversation)) || 'Someone',
    };
  });
}

/** Everyone who has pitched for one of this seeker's requests. */
export async function getApplicants(
  requestId: string,
  viewerId: string,
): Promise<ApplicationView[]> {
  const supabase = await createClient();
  const [{ data, error }, names] = await Promise.all([
    supabase
      .from('request_applications')
      .select(APPLICATION_SELECT)
      .eq('request_id', requestId)
      // A withdrawn pitch is gone from the seeker's point of view; the row stays
      // so the scholar cannot silently un-send something already read.
      .neq('status', 'withdrawn')
      .order('created_at', { ascending: false }),
    counterpartyNames(supabase),
  ]);

  if (error) {
    console.error('[getApplicants]', error.message);
    return [];
  }

  const rows = data as unknown as ApplicationRow[];
  const matches = await matchingServices(supabase, requestId, [
    ...new Set(rows.map((r) => r.scholar_id)),
  ]);
  return rows.map((r) => ({
    ...mapApplication(r, names, viewerId),
    matchingServiceId: matches.get(r.scholar_id) ?? null,
  }));
}

/**
 * Per scholar, the first service the request asked for that they actively offer.
 *
 * Both reads are already open to the seeker: `request_services` is owner-read,
 * and `scholar_services` is readable for any listed scholar. A failure only costs
 * the pre-selection, so it is logged and swallowed rather than failing the page.
 */
async function matchingServices(
  supabase: Awaited<ReturnType<typeof createClient>>,
  requestId: string,
  scholarIds: string[],
): Promise<Map<string, number>> {
  if (scholarIds.length === 0) return new Map();

  const { data: wanted, error: wantedError } = await supabase
    .from('request_services')
    .select('service_id')
    .eq('request_id', requestId);
  if (wantedError || !wanted?.length) {
    if (wantedError) console.error('[getApplicants] request services', wantedError.message);
    return new Map();
  }

  const { data: offered, error: offeredError } = await supabase
    .from('scholar_services')
    .select('scholar_id, service_id')
    .in('scholar_id', scholarIds)
    .in(
      'service_id',
      wanted.map((w) => w.service_id),
    )
    .eq('is_active', true)
    .order('service_id');
  if (offeredError) {
    console.error('[getApplicants] scholar services', offeredError.message);
    return new Map();
  }

  const out = new Map<string, number>();
  for (const o of offered ?? []) {
    if (!out.has(o.scholar_id)) out.set(o.scholar_id, o.service_id);
  }
  return out;
}

export async function countOpenRequests(userId: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from('requests')
    .select('id', { count: 'exact', head: true })
    .eq('seeker_id', userId)
    .eq('status', 'open')
    // A request staff took down is not live, whatever its status says.
    .is('removed_at', null);
  return count ?? 0;
}
