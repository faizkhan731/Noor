import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { RatePeriod } from '@/lib/format/money';
import type { Enums } from '@/types/database';
import type { VerificationLevel } from '@/config/site';

/** Narrowed to the database's own enums, so a filter value that the column
 *  cannot hold is a type error rather than a PostgREST 400 at runtime. */
export type ListingStatus = Enums<'listing_status'>;
export type BookingStatusFilter = Enums<'booking_status'>;
export type VerificationLevelFilter = Enums<'verification_level'>;

/**
 * The admin console's reads.
 *
 * Every query here runs under the **staff member's own session**, not the admin
 * client. That is deliberate: `is_staff()` appears in the RLS policies on
 * `profiles`, `requests`, `reviews` and the rest, so the same rules that decide
 * what a moderator may see in the product decide what they see here. Reaching
 * for `createAdminClient()` would bypass RLS and, with it, the safeguarding
 * partition that keeps child-safety reports away from moderators.
 *
 * Nothing is cached. An admin console showing yesterday's queue is worse than
 * one that takes an extra 200ms.
 */

export type AdminStats = {
  totalScholars: number;
  listedScholars: number;
  verifiedScholars: number;
  totalSeekers: number;
  pendingVerification: number;
  openRequests: number;
  completedBookings: number;
  liveBookings: number;
  openReports: number;
  newThisWeek: number;
};

const sevenDaysAgo = () => new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

export async function getAdminStats(): Promise<AdminStats> {
  const supabase = await createClient();
  const since = sevenDaysAgo();

  // `head: true` throughout — every one of these is a number, and shipping rows
  // to count them would make the console the slowest page in the product.
  const [
    scholars,
    listed,
    verified,
    scholarRoles,
    profiles,
    pending,
    requests,
    completed,
    live,
    reports,
    recent,
  ] = await Promise.all([
    supabase.from('scholars').select('id', { count: 'exact', head: true }),
    supabase.from('scholars').select('id', { count: 'exact', head: true }).eq('status', 'listed'),
    supabase
      .from('scholars')
      .select('id', { count: 'exact', head: true })
      .in('verification_level', ['document_verified', 'institution_endorsed']),
    supabase
      .from('user_roles')
      .select('user_id', { count: 'exact', head: true })
      .eq('role', 'scholar'),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).is('deleted_at', null),
    supabase
      .from('verification_requests')
      .select('id', { count: 'exact', head: true })
      .in('status', ['pending', 'info_requested']),
    supabase.from('requests').select('id', { count: 'exact', head: true }).eq('status', 'open'),
    supabase
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'completed'),
    supabase
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .in('status', ['pending', 'accepted', 'confirmed', 'in_progress']),
    supabase.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'open'),
    supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', since)
      .is('deleted_at', null),
  ]);

  const scholarCount = scholarRoles.count ?? 0;
  const profileCount = profiles.count ?? 0;

  return {
    totalScholars: scholars.count ?? 0,
    listedScholars: listed.count ?? 0,
    verifiedScholars: verified.count ?? 0,
    // Everyone who is not a teacher. `handle_new_user` grants `seeker` to every
    // account including scholars, so counting that role would double-count —
    // this subtracts instead.
    totalSeekers: Math.max(profileCount - scholarCount, 0),
    pendingVerification: pending.count ?? 0,
    openRequests: requests.count ?? 0,
    completedBookings: completed.count ?? 0,
    liveBookings: live.count ?? 0,
    openReports: reports.count ?? 0,
    newThisWeek: recent.count ?? 0,
  };
}

export type AdminPerson = {
  id: string;
  fullName: string;
  createdAt: string;
  suspendedAt: string | null;
  suspendedReason: string | null;
  roles: string[];
  scholar: {
    slug: string;
    status: string;
    verificationLevel: VerificationLevel;
    completionScore: number;
  } | null;
};

type PersonRow = {
  id: string;
  full_name: string;
  created_at: string;
  suspended_at: string | null;
  suspended_reason: string | null;
  user_roles: { role: string }[];
  scholars: {
    slug: string;
    status: string;
    verification_level: string;
    completion_score: number;
  } | null;
};

/**
 * People, newest first.
 *
 * Note what this does NOT select: `phone`, `date_of_birth`, `address_line`.
 * Staff can read the whole `profiles` row under `profiles_select_self`, so the
 * restraint here is in the column list rather than in the policy — a moderator
 * reviewing a report has no business seeing a seeker's home address, and the
 * cheapest way to guarantee that is not to fetch it.
 */
export async function listPeople(options: {
  role?: 'scholar' | 'seeker' | 'suspended';
  q?: string;
  limit?: number;
}): Promise<AdminPerson[]> {
  const supabase = await createClient();

  let query = supabase
    .from('profiles')
    .select(
      /*
        Both embeds name their foreign key, and both have to.

        `user_roles` has two FKs to `profiles` — `user_id` and `granted_by`. And
        `profiles` reaches `scholars` two ways: directly by `scholars.id`, and as
        a many-to-many through `verification_requests`, which references both.
        Either ambiguity makes PostgREST reject the *whole* query with "Could not
        embed because more than one relationship was found", and the error was
        swallowed into an empty array below — so the console rendered "Nobody
        matches that" and looked quiet rather than broken. The identical failure
        is documented above `SELECT` in `features/booking/queries.ts`.
      */
      `id, full_name, created_at, suspended_at, suspended_reason,
       user_roles!user_roles_user_id_fkey(role),
       scholars!scholars_id_fkey(slug, status, verification_level, completion_score)`,
    )
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(options.limit ?? 60);

  if (options.q) query = query.ilike('full_name', `%${options.q}%`);
  if (options.role === 'suspended') query = query.not('suspended_at', 'is', null);

  const { data, error } = await query;

  if (error) {
    console.error('[listPeople]', error.message);
    return [];
  }

  const rows = (data as unknown as PersonRow[]).map((p): AdminPerson => ({
    id: p.id,
    fullName: p.full_name,
    createdAt: p.created_at,
    suspendedAt: p.suspended_at,
    suspendedReason: p.suspended_reason,
    roles: p.user_roles.map((r) => r.role),
    scholar: p.scholars
      ? {
          slug: p.scholars.slug,
          status: p.scholars.status,
          verificationLevel: p.scholars.verification_level as VerificationLevel,
          completionScore: p.scholars.completion_score,
        }
      : null,
  }));

  // Role filtering happens here rather than in the query: PostgREST cannot
  // filter a parent by "has a child row with role = x" without an inner-join
  // hint that would also drop the other roles from the embed, and the page size
  // is 60.
  if (options.role === 'scholar') return rows.filter((p) => p.roles.includes('scholar'));
  if (options.role === 'seeker') return rows.filter((p) => !p.roles.includes('scholar'));
  return rows;
}

export type AdminReview = {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  isHidden: boolean;
  hiddenReason: string | null;
  createdAt: string;
  scholarSlug: string | null;
};

export async function listReviews(
  options: { hidden?: boolean; limit?: number } = {},
): Promise<AdminReview[]> {
  const supabase = await createClient();

  let query = supabase
    .from('reviews')
    .select('id, rating, title, body, is_hidden, hidden_reason, created_at, scholars(slug)')
    .order('created_at', { ascending: false })
    .limit(options.limit ?? 50);

  if (options.hidden !== undefined) query = query.eq('is_hidden', options.hidden);

  const { data, error } = await query;

  if (error) {
    console.error('[listReviews]', error.message);
    return [];
  }

  return (data ?? []).map((r) => ({
    id: r.id,
    rating: r.rating,
    title: r.title,
    body: r.body,
    isHidden: r.is_hidden,
    hiddenReason: r.hidden_reason,
    createdAt: r.created_at,
    scholarSlug: r.scholars?.slug ?? null,
  }));
}

export type AdminRequest = {
  id: string;
  reference: string;
  title: string;
  status: string;
  audience: string;
  applicationCount: number;
  cityName: string | null;
  createdAt: string;
  /** When staff took it off the board (migration 0046), or null. */
  removedAt: string | null;
};

export type RequestFilters = {
  /** A reference (`RQ-1A2B3C4D`, exact) or words from the title. */
  q?: string;
  /** Only requests staff have taken off the board. */
  removed?: boolean;
  limit?: number;
};

const REFERENCE = /^RQ-[0-9A-F]{8}$/i;

/**
 * Every request on the platform.
 *
 * Staff read `requests` directly through `requests_owner_all`, whose USING
 * clause includes `is_staff()`. They see the seeker id in principle; this
 * column list does not fetch it, because oversight of the board does not
 * require knowing who posted what.
 *
 * `q` is how a report card links here: by reference, so the row is found however
 * far down the list it would otherwise be.
 */
export async function listRequests(filters: RequestFilters = {}): Promise<AdminRequest[]> {
  const supabase = await createClient();
  const q = filters.q?.trim();

  let query = supabase
    .from('requests')
    .select(
      'id, reference, title, status, audience, application_count, created_at, removed_at, cities(name)',
    )
    .order('created_at', { ascending: false })
    .limit(filters.limit ?? 60);

  if (q) {
    query = REFERENCE.test(q)
      ? query.eq('reference', q.toUpperCase())
      : // `%` and `_` are wildcards to ilike; a search for "50%" means the text.
        query.ilike('title', `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
  }
  if (filters.removed) query = query.not('removed_at', 'is', null);

  const { data, error } = await query;

  if (error) {
    console.error('[listRequests]', error.message);
    return [];
  }

  return (data ?? []).map((r) => ({
    id: r.id,
    reference: r.reference,
    title: r.title,
    status: r.status,
    audience: r.audience,
    applicationCount: r.application_count,
    cityName: r.cities?.name ?? null,
    createdAt: r.created_at,
    removedAt: r.removed_at,
  }));
}

/* ─── The audit trail (F4) ──────────────────────────────────────────────────
 *
 * `audit_log` has no policy and no grant for any client role, and keeps none:
 * that is what makes it append-only. The single read path is
 * `read_audit_log()`, a `security definer` function gated on `is_staff()` whose
 * result type cannot express `ip` or `user_agent`, which hides every row about
 * a safeguarding report or message from a moderator (by subject, and the legacy
 * subject-less rows by name — migration 0043), and which redacts personal-data
 * keys out of the JSONB payloads inside the database. See migrations 0037/0043
 * and docs/04 §17 — none of those guarantees are re-implemented here, on purpose.
 *
 * `subjectType: 'scholar'` is a teacher's whole trail — verification requests and
 * decisions, suspensions, document expiry and listing changes — not only the rows
 * literally filed under `scholar`.
 */

export type AuditPayloadEntry = { key: string; value: string };

export type AdminAuditEvent = {
  id: number;
  createdAt: string;
  action: string;
  /** The action family, e.g. `verification` from `verification.approve`. */
  family: string;
  actorId: string | null;
  actorName: string | null;
  subjectType: string | null;
  subjectId: string | null;
  before: AuditPayloadEntry[];
  after: AuditPayloadEntry[];
};

export type AuditFilters = {
  action?: string;
  actorId?: string;
  subjectType?: string;
  subjectId?: string;
  /** Keyset cursor: return events older than this id. */
  before?: number;
  limit?: number;
};

/** How many events a page of `/admin/audit` shows. */
export const AUDIT_PAGE_SIZE = 40;

/** Longest value rendered for one payload key. A pasted 4 000-character
 *  message in a payload would otherwise push the whole page apart. */
const PAYLOAD_VALUE_MAX = 240;

/**
 * A JSONB payload as a list of label/value pairs.
 *
 * The component takes a view-model, not raw JSON — and specifically not a
 * pre-serialised HTML string. Values are already redacted by
 * `audit_payload_visible()` in the database; this only decides how to *print*
 * what survived. Nested objects and arrays are stringified rather than
 * recursed into: the payloads current writers produce are flat, and a
 * recursive tree component would be a lot of surface for a case that does not
 * exist yet.
 */
function payloadEntries(payload: unknown): AuditPayloadEntry[] {
  if (payload === null || payload === undefined) return [];

  if (typeof payload !== 'object') {
    return [{ key: 'value', value: truncate(String(payload)) }];
  }

  if (Array.isArray(payload)) {
    return [{ key: 'value', value: truncate(JSON.stringify(payload)) }];
  }

  return Object.entries(payload as Record<string, unknown>).map(([key, value]) => ({
    key,
    value:
      value === null
        ? '—'
        : typeof value === 'object'
          ? truncate(JSON.stringify(value))
          : truncate(String(value)),
  }));
}

function truncate(value: string): string {
  return value.length > PAYLOAD_VALUE_MAX ? `${value.slice(0, PAYLOAD_VALUE_MAX)}…` : value;
}

/**
 * One page of the trail, newest first.
 *
 * Asks for `limit + 1` rows so the caller can tell whether an older page
 * exists without a `count(*)`, which on the one table that only ever grows
 * would materialise the whole matching set for every page view.
 */
export async function listAuditEvents(
  filters: AuditFilters = {},
): Promise<{ events: AdminAuditEvent[]; hasMore: boolean }> {
  const supabase = await createClient();
  const limit = filters.limit ?? AUDIT_PAGE_SIZE;

  const { data, error } = await supabase.rpc('read_audit_log', {
    p_action: filters.action ?? undefined,
    p_actor_id: filters.actorId ?? undefined,
    p_subject_type: filters.subjectType ?? undefined,
    p_subject_id: filters.subjectId ?? undefined,
    p_before_id: filters.before ?? undefined,
    p_limit: limit + 1,
  });

  if (error) {
    // A refusal here is `42501` from the function's own `is_staff()` gate, which
    // the page has already checked with `requireStaff()`. Anything else is a
    // real fault, and either way an empty trail is the honest answer rather
    // than a crash on a console page.
    console.error('[listAuditEvents]', error.message);
    return { events: [], hasMore: false };
  }

  const rows = data ?? [];
  const page = rows.slice(0, limit);

  return {
    hasMore: rows.length > limit,
    events: page.map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      action: row.action,
      family: row.action.split('.')[0] ?? row.action,
      actorId: row.actor_id ?? null,
      actorName: row.actor_name ?? null,
      subjectType: row.subject_type ?? null,
      subjectId: row.subject_id ?? null,
      before: payloadEntries(row.before),
      after: payloadEntries(row.after),
    })),
  };
}

/**
 * Whose trail this is, for the heading of a teacher's History.
 *
 * `read_audit_log(p_subject_type => 'scholar', p_subject_id => <id>)` returns the
 * teacher's whole history (migration 0043); this only names them. A uuid that is
 * not a teacher returns null, and the page says so rather than titling an empty
 * trail with nobody's name.
 */
export async function getTeacherForTrail(
  scholarId: string,
): Promise<{ name: string; slug: string } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(scholarId)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from('scholars')
    // The key is named because `profiles` reaches `scholars` two ways — see
    // `listScholars` below.
    .select('slug, profiles!scholars_id_fkey(full_name, display_name)')
    .eq('id', scholarId)
    .maybeSingle();
  if (!data) return null;
  const profile = data.profiles;
  return {
    name: profile?.display_name?.trim() || profile?.full_name?.trim() || data.slug,
    slug: data.slug,
  };
}

/* ─── Scholars (docs/10 §3: "All scholars, filter by status/level/city") ────── */

export type AdminScholar = {
  id: string;
  slug: string;
  fullName: string;
  headline: string | null;
  status: string;
  verificationLevel: VerificationLevel;
  completionScore: number;
  ratingAvg: number;
  ratingCount: number;
  completedBookings: number;
  cityName: string | null;
  stateName: string | null;
  suspended: boolean;
  createdAt: string;
  publishedAt: string | null;
};

type ScholarRow = {
  id: string;
  slug: string;
  headline: string | null;
  status: string;
  verification_level: string;
  completion_score: number;
  rating_avg: number | string;
  rating_count: number;
  completed_bookings: number;
  created_at: string;
  published_at: string | null;
  cities: { name: string } | null;
  states: { name: string } | null;
  profiles: { full_name: string; suspended_at: string | null } | null;
};

/**
 * Every teacher on the platform, whatever their listing status.
 *
 * `/admin/users` covers *people*; this covers *listings*, which is a different
 * question — a draft profile stuck at 45% and an unlisted verified scholar are
 * both invisible in search and neither shows up as a problem in a list of
 * accounts.
 *
 * The name comes from an embed on `profiles!scholars_id_fkey`, naming the key
 * because `profiles` reaches `scholars` two ways (directly, and through
 * `verification_requests`) and an ambiguous embed makes PostgREST reject the
 * whole query — a failure this codebase has swallowed into an empty array twice.
 * Two columns only: staff may read the whole row, and a listing review has no
 * use for a phone number.
 */
export async function listScholars(
  options: {
    status?: ListingStatus;
    level?: VerificationLevelFilter;
    q?: string;
    limit?: number;
  } = {},
): Promise<AdminScholar[]> {
  const supabase = await createClient();

  let query = supabase
    .from('scholars')
    .select(
      `id, slug, headline, status, verification_level, completion_score,
       rating_avg, rating_count, completed_bookings, created_at, published_at,
       cities(name), states(name),
       profiles!scholars_id_fkey(full_name, suspended_at)`,
    )
    .order('created_at', { ascending: false })
    .limit(options.limit ?? 60);

  if (options.status) query = query.eq('status', options.status);
  if (options.level) query = query.eq('verification_level', options.level);
  if (options.q) query = query.ilike('slug', `%${options.q}%`);

  const { data, error } = await query;

  if (error) {
    console.error('[listScholars]', error.message);
    return [];
  }

  return (data as unknown as ScholarRow[]).map((s) => ({
    id: s.id,
    slug: s.slug,
    fullName: s.profiles?.full_name ?? s.slug,
    headline: s.headline,
    status: s.status,
    verificationLevel: s.verification_level as VerificationLevel,
    completionScore: s.completion_score,
    ratingAvg: Number(s.rating_avg),
    ratingCount: s.rating_count,
    completedBookings: s.completed_bookings,
    cityName: s.cities?.name ?? null,
    stateName: s.states?.name ?? null,
    suspended: s.profiles?.suspended_at !== null && s.profiles?.suspended_at !== undefined,
    createdAt: s.created_at,
    publishedAt: s.published_at,
  }));
}

/* ─── Bookings (docs/10 §3: "All bookings, funnel view") ─────────────────────
 *
 * Read under the staff member's own session through `bookings_party_read`,
 * whose USING clause includes `is_staff()`.
 *
 * **Contact details are not here and cannot be.** PRD TS-1 gates a phone number
 * behind acceptance, and the only path to one is `booking_contact()`, which
 * returns nothing until the booking is accepted *and* is scoped to the two
 * parties. Oversight of the funnel needs status, dates and money, none of which
 * is a contact detail — so the column list stops there and the seeker is named
 * from `profiles` in a separate query rather than by widening anything.
 */

export type AdminBooking = {
  id: string;
  reference: string;
  status: string;
  mode: string;
  serviceName: string;
  scholarName: string;
  scholarSlug: string | null;
  seekerName: string;
  agreedAmountMinor: number | null;
  ratePeriod: RatePeriod | null;
  currency: string;
  createdAt: string;
  respondedAt: string | null;
  completedAt: string | null;
};

export type BookingFunnel = {
  total: number;
  pending: number;
  accepted: number;
  completed: number;
  declined: number;
  cancelled: number;
  expired: number;
  noShow: number;
};

type BookingRow = {
  id: string;
  reference: string;
  status: string;
  mode: string;
  seeker_id: string;
  scholar_id: string;
  agreed_amount_minor: number | string | null;
  rate_period: string | null;
  currency: string;
  created_at: string;
  responded_at: string | null;
  completed_at: string | null;
  services: { name: string } | null;
  scholar_row: { slug: string } | null;
};

export async function listBookings(
  options: { status?: BookingStatusFilter; limit?: number } = {},
): Promise<AdminBooking[]> {
  const supabase = await createClient();

  let query = supabase
    .from('bookings')
    .select(
      `id, reference, status, mode, seeker_id, scholar_id,
       agreed_amount_minor, rate_period, currency, created_at, responded_at, completed_at,
       services(name),
       scholar_row:scholars!bookings_scholar_id_fkey(slug)`,
    )
    .order('created_at', { ascending: false })
    .limit(options.limit ?? 60);

  if (options.status) query = query.eq('status', options.status);

  const { data, error } = await query;

  if (error) {
    console.error('[listBookings]', error.message);
    return [];
  }

  const rows = data as unknown as BookingRow[];

  // Names in one extra round trip rather than an embed: `bookings.scholar_id`
  // references `scholars(id)`, not `profiles(id)`, so `profiles!bookings_scholar_id_fkey`
  // names a relationship that does not exist and PostgREST rejects the entire
  // query — the exact failure documented in `features/booking/queries.ts`.
  const ids = [...new Set(rows.flatMap((r) => [r.seeker_id, r.scholar_id]))];
  const names = new Map<string, string>();

  if (ids.length > 0) {
    const { data: people, error: peopleError } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', ids);

    if (peopleError) {
      // Degrade to unnamed rows rather than to no rows: knowing the funnel
      // matters more than knowing whose booking each row is.
      console.error('[listBookings:names]', peopleError.message);
    }
    for (const p of people ?? []) names.set(p.id, p.full_name);
  }

  return rows.map((b) => ({
    id: b.id,
    reference: b.reference,
    status: b.status,
    mode: b.mode,
    serviceName: b.services?.name ?? 'Enquiry',
    scholarName: names.get(b.scholar_id) ?? 'Teacher',
    scholarSlug: b.scholar_row?.slug ?? null,
    seekerName: names.get(b.seeker_id) ?? 'Seeker',
    agreedAmountMinor:
      b.agreed_amount_minor === null ? null : Math.round(Number(b.agreed_amount_minor)),
    ratePeriod: (b.rate_period as RatePeriod) ?? null,
    currency: b.currency,
    createdAt: b.created_at,
    respondedAt: b.responded_at,
    completedAt: b.completed_at,
  }));
}

/**
 * The funnel counts, from the whole table rather than from the page.
 *
 * `head: true` per status: a funnel computed from the 60 rows on screen would
 * be a funnel of the most recent 60 bookings, which is not what the label says.
 */
export async function getBookingFunnel(): Promise<BookingFunnel> {
  const supabase = await createClient();
  const count = (status?: BookingStatusFilter) => {
    const q = supabase.from('bookings').select('id', { count: 'exact', head: true });
    return status ? q.eq('status', status) : q;
  };

  const [total, pending, accepted, completed, declined, cancelled, expired, noShow] =
    await Promise.all([
      count(),
      count('pending'),
      count('accepted'),
      count('completed'),
      count('declined'),
      count('cancelled'),
      count('expired'),
      count('no_show'),
    ]);

  return {
    total: total.count ?? 0,
    pending: pending.count ?? 0,
    accepted: accepted.count ?? 0,
    completed: completed.count ?? 0,
    declined: declined.count ?? 0,
    cancelled: cancelled.count ?? 0,
    expired: expired.count ?? 0,
    noShow: noShow.count ?? 0,
  };
}

/* ─── Testimonials (PRD C8: "admin-curated") ────────────────────────────────
 *
 * The home page's only content with no editor. `getTestimonials()` reads the
 * published ones through `publicDb` with a `'use cache'` tag; this reads *all*
 * of them under the staff session, which `testimonials_public_read`
 * (`is_published or is_staff()`) permits.
 */

export type AdminTestimonial = {
  id: string;
  quote: string;
  authorName: string;
  authorRole: string | null;
  authorCity: string | null;
  rating: number | null;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
};

export async function listTestimonials(): Promise<AdminTestimonial[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('testimonials')
    .select(
      'id, quote, author_name, author_role, author_city, rating, is_published, sort_order, created_at',
    )
    // Unpublished first, then by the order the home page would use: the drafts
    // are the ones needing a decision.
    .order('is_published')
    .order('sort_order')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[listTestimonials]', error.message);
    return [];
  }

  return (data ?? []).map((t) => ({
    id: t.id,
    quote: t.quote,
    authorName: t.author_name,
    authorRole: t.author_role,
    authorCity: t.author_city,
    rating: t.rating,
    isPublished: t.is_published,
    sortOrder: t.sort_order,
    createdAt: t.created_at,
  }));
}

/**
 * Every city, active or not, with its coordinates.
 *
 * Through `admin_list_cities()` rather than a PostgREST select, for one reason:
 * `cities.location` is a PostGIS geography and PostgREST returns it as an opaque
 * encoded string, so the edit form could never prefill a latitude (the same reason
 * `prayer_cities()` exists — migration 0019).
 *
 * The function is `security invoker`, so this runs under the staff session and
 * `cities_staff_read` is what makes the inactive rows visible. A seeker calling the
 * same function gets only the active ones. RLS is the boundary; the function is
 * only there to decode a geometry.
 */
export type AdminCity = {
  id: number;
  name: string;
  slug: string;
  stateId: number;
  stateName: string;
  stateSlug: string;
  countrySlug: string;
  population: number | null;
  scholarCount: number;
  isActive: boolean;
  lat: number | null;
  lng: number | null;
  /** The public page this row produces. Empty while the city is deactivated. */
  path: string | null;
};

export async function listCities(search?: string): Promise<AdminCity[]> {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('admin_list_cities', {
    p_search: search?.trim() || undefined,
    p_limit: 1000,
  });

  if (error) {
    console.error('[listCities]', error.message);
    return [];
  }

  return (data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    stateId: c.state_id,
    stateName: c.state_name,
    stateSlug: c.state_slug,
    countrySlug: c.country_slug,
    // The generator types a function's columns as non-null because Postgres does
    // not describe nullability for a `returns table`. These three genuinely are
    // nullable, so they are narrowed here rather than trusted.
    population: (c.population as number | null) ?? null,
    scholarCount: c.scholar_count,
    isActive: c.is_active,
    lat: (c.lat as number | null) ?? null,
    lng: (c.lng as number | null) ?? null,
    path: c.is_active ? `/${c.country_slug}/${c.state_slug}/${c.slug}` : null,
  }));
}
