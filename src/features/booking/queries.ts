import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { RatePeriod } from '@/lib/format/money';
import type { BookingStatus } from './schemas';

export type BookingSummary = {
  id: string;
  reference: string;
  status: BookingStatus;
  mode: string;
  serviceName: string;
  counterpartyName: string;
  counterpartySlug: string | null;
  startsOn: string | null;
  endsOn: string | null;
  recursWeeklyOn: number[] | null;
  recursUntil: string | null;
  budgetMinMinor: number | null;
  budgetMaxMinor: number | null;
  agreedAmountMinor: number | null;
  ratePeriod: RatePeriod | null;
  currency: string;
  message: string | null;
  declineReason: string | null;
  cancelReason: string | null;
  contactUnlocked: boolean;
  createdAt: string;
  expiresAt: string;
};

export type BookingEvent = {
  id: number;
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  createdAt: string;
};

/** Contact details, only ever via the gated RPC. */
export type Counterparty = {
  party: 'seeker' | 'scholar';
  fullName: string;
  phone: string | null;
  email: string | null;
};

const toNum = (v: number | string | null): number | null =>
  v === null ? null : Math.round(Number(v));

type Row = {
  id: string;
  reference: string;
  status: string;
  mode: string;
  starts_on: string | null;
  ends_on: string | null;
  recurs_weekly_on: number[] | null;
  recurs_until: string | null;
  budget_min_minor: number | string | null;
  budget_max_minor: number | string | null;
  agreed_amount_minor: number | string | null;
  rate_period: string | null;
  currency: string;
  message: string | null;
  decline_reason: string | null;
  cancel_reason: string | null;
  contact_unlocked_at: string | null;
  created_at: string;
  expires_at: string;
  seeker_id: string;
  scholar_id: string;
  services: { name: string } | null;
  scholar_row: { slug: string } | null;
};

const SELECT = `
  id, reference, status, mode, starts_on, ends_on, recurs_weekly_on, recurs_until,
  budget_min_minor, budget_max_minor, agreed_amount_minor, rate_period, currency,
  message, decline_reason, cancel_reason, contact_unlocked_at, created_at, expires_at,
  seeker_id, scholar_id,
  services(name),
  scholar_row:scholars!bookings_scholar_id_fkey(slug)
`;

/*
  Names do not come from this query, and cannot.

  `profiles_select_self` is `id = (select auth.uid()) or public.is_staff()` — self
  **plus staff**, measured, not self-only as this comment used to claim. What it does
  not have, and must never gain, is a *relationship-scoped* path: the row carries
  `phone`, `date_of_birth` and `address_line`, so "anyone I share a booking with"
  would hand a scholar the seeker's phone number the moment an enquiry landed, before
  acceptance (PRD TS-1).

  The consequence for this query is the same either way: neither party to a booking
  is staff, so an embed like `seeker:profiles!bookings_seeker_id_fkey(...)` silently
  resolves to null. Worse, naming a relationship that does not exist —
  `profiles!bookings_scholar_id_fkey`, where that key actually references
  `scholars(id)` — makes PostgREST reject the *whole* query with "Could not find a
  relationship between 'bookings' and 'profiles' in the schema cache". That error
  was swallowed into an empty array below, so every enquiry list in the product
  rendered its empty state and looked quiet rather than broken. Caught by
  `tests/e2e/03-enquiry-lifecycle.spec.ts`.

  Display names come from `booking_counterparty_names()` instead: a
  `security definer` function whose return type is id and name only, scoped to the
  caller's own bookings. That is the rule AGENTS.md states — when a party needs
  something about the other party, add a function whose return type **cannot express**
  the sensitive column. A policy you widened is a leak; a column you never returned
  cannot become one. See migration 0029.
*/

function map(row: Row, viewerId: string, names: Map<string, string>): BookingSummary {
  const viewerIsScholar = row.scholar_id === viewerId;
  const counterpartyId = viewerIsScholar ? row.seeker_id : row.scholar_id;
  return {
    id: row.id,
    reference: row.reference,
    status: row.status as BookingStatus,
    mode: row.mode,
    serviceName: row.services?.name ?? 'Enquiry',
    // Falls back only when the counterparty has erased their account, which
    // `booking_counterparty_names()` filters on `deleted_at`.
    counterpartyName: names.get(counterpartyId) ?? (viewerIsScholar ? 'Someone' : 'Scholar'),
    counterpartySlug: viewerIsScholar ? null : (row.scholar_row?.slug ?? null),
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    recursWeeklyOn: row.recurs_weekly_on,
    recursUntil: row.recurs_until,
    budgetMinMinor: toNum(row.budget_min_minor),
    budgetMaxMinor: toNum(row.budget_max_minor),
    agreedAmountMinor: toNum(row.agreed_amount_minor),
    ratePeriod: (row.rate_period as RatePeriod) ?? null,
    currency: row.currency,
    message: row.message,
    declineReason: row.decline_reason,
    cancelReason: row.cancel_reason,
    contactUnlocked: row.contact_unlocked_at !== null,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

/**
 * Display names of everyone the caller shares a booking with.
 *
 * One extra round trip rather than an embed, because `profiles` is self-read
 * only and deliberately stays that way — see the note above `SELECT`. A failure
 * here degrades to unnamed rows rather than to no rows: knowing *that* you have
 * an enquiry matters more than knowing whose it is.
 */
async function counterpartyNames(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Map<string, string>> {
  const { data, error } = await supabase.rpc('booking_counterparty_names');

  if (error) {
    console.error('[counterpartyNames]', error.message);
    return new Map();
  }

  return new Map(
    (data ?? [])
      .filter((r): r is { user_id: string; display_name: string } => Boolean(r.display_name))
      .map((r) => [r.user_id, r.display_name]),
  );
}

/**
 * Not cached. Bookings are per-user, change constantly, and a stale inbox is
 * worse than a slow one — these always render inside <Suspense>.
 */
export async function getBookingsFor(
  userId: string,
  side: 'scholar' | 'seeker',
): Promise<BookingSummary[]> {
  const supabase = await createClient();
  const [{ data, error }, names] = await Promise.all([
    supabase
      .from('bookings')
      .select(SELECT)
      .eq(side === 'scholar' ? 'scholar_id' : 'seeker_id', userId)
      .order('created_at', { ascending: false }),
    counterpartyNames(supabase),
  ]);

  if (error) {
    console.error('[getBookingsFor]', error.message);
    return [];
  }
  return (data as unknown as Row[]).map((r) => map(r, userId, names));
}

export async function getBookingDetail(
  bookingId: string,
  userId: string,
): Promise<{ booking: BookingSummary; events: BookingEvent[]; viewerIsScholar: boolean } | null> {
  const supabase = await createClient();

  // RLS restricts this to the two parties and staff, so a wrong id simply
  // returns nothing rather than leaking that it exists.
  const { data } = await supabase.from('bookings').select(SELECT).eq('id', bookingId).maybeSingle();
  if (!data) return null;

  const row = data as unknown as Row;

  const [{ data: events }, names] = await Promise.all([
    supabase
      .from('booking_events')
      .select('id, from_status, to_status, created_at')
      .eq('booking_id', bookingId)
      .order('created_at'),
    counterpartyNames(supabase),
  ]);

  return {
    booking: map(row, userId, names),
    viewerIsScholar: row.scholar_id === userId,
    events: (events ?? []).map((e) => ({
      id: e.id,
      fromStatus: e.from_status as BookingStatus | null,
      toStatus: e.to_status as BookingStatus,
      createdAt: e.created_at,
    })),
  };
}

/**
 * The counterparty's contact details.
 *
 * Goes through `booking_contact()`, which returns nothing until the booking is
 * accepted. There is deliberately no other way to obtain these — not a join,
 * not a select (PRD TS-1).
 */
export async function getCounterparty(bookingId: string): Promise<Counterparty | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('booking_contact', { p_booking_id: bookingId });

  if (error || !data || data.length === 0) return null;

  const row = data[0] as {
    party: string;
    full_name: string;
    phone: string | null;
    email: string | null;
  };
  return {
    party: row.party as 'seeker' | 'scholar',
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
  };
}

export function countByStatus(bookings: BookingSummary[]) {
  return {
    new: bookings.filter((b) => b.status === 'pending').length,
    active: bookings.filter((b) => ['accepted', 'confirmed', 'in_progress'].includes(b.status))
      .length,
    completed: bookings.filter((b) => b.status === 'completed').length,
    closed: bookings.filter((b) =>
      ['declined', 'cancelled', 'no_show', 'expired'].includes(b.status),
    ).length,
  };
}
