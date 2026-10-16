/**
 * Choosing "three other scholars who could help" — the pure part.
 *
 * Used in three places, which is why it is one function: the seeker's view of a
 * declined, expired or long-unanswered enquiry, the decline notification, and the
 * 72-hour message (docs/03 UF-1, UF-3). All three must suggest the same people,
 * or the notification promises a list the page does not show.
 *
 * **What this may order by, and what it may not.** Candidates arrive already in
 * `search_scholars()` order — the one audited ranking (PRD TS-4). This only
 * groups them: by what the decline reason says went wrong, then verified before
 * unverified, then where they teach. Within a group, search order is kept. The
 * view-model below has no maslak or madhhab field at all, so neither can become
 * an input here by accident; `tests/unit/booking-alternatives.test.ts` also fails
 * if either word appears in this file's code.
 *
 * No `server-only` import: this is pure and unit-tested.
 */

import type { BookingStatus } from './schemas';
import { DECLINE_REASONS } from './schemas';

export type DeclineReasonCode = (typeof DECLINE_REASONS)[number]['value'];

/** The compact card's view-model. Public profile facts only. */
export type AlternativeScholar = {
  id: string;
  slug: string;
  fullName: string;
  avatarUrl: string | null;
  headline: string | null;
  cityName: string | null;
  verificationLevel: string;
  verifiedAt: string | null;
  ratingAvg: number;
  ratingCount: number;
  teachesOnline: boolean;
  teachesOffline: boolean;
  salaryMinMinor: number | null;
  salaryPeriod: string | null;
};

/**
 * Where a candidate came from. `city` = teaches in person in the enquiry's city;
 * `online` = teaches online, anywhere.
 */
export type CandidateSource = 'city' | 'online';

export type Candidate = { scholar: AlternativeScholar; source: CandidateSource };

export type RankOptions = {
  reason: DeclineReasonCode | null;
  /** The seeker's stated budget ceiling, in minor units. */
  budgetMaxMinor: number | null;
  /** The period the budget is expressed in — `month` unless terms said otherwise. */
  budgetPeriod: string;
  /** Never suggested: the scholar who declined, the seeker, anyone already asked. */
  excludeIds: ReadonlySet<string>;
  limit?: number;
};

export const ALTERNATIVES_LIMIT = 3;

const VERIFIED = new Set(['document_verified', 'institution_endorsed']);

export function isVerified(level: string): boolean {
  return VERIFIED.has(level);
}

/**
 * `decline_reason` is stored as the code, or `code: free-text note` — the
 * action writes it that way. Anything else (a legacy free-text value) has no
 * code and shapes nothing.
 */
export function parseDeclineReason(raw: string | null | undefined): {
  code: DeclineReasonCode | null;
  label: string | null;
  note: string | null;
} {
  if (!raw) return { code: null, label: null, note: null };
  const idx = raw.indexOf(':');
  const head = (idx === -1 ? raw : raw.slice(0, idx)).trim();
  const match = DECLINE_REASONS.find((r) => r.value === head);
  if (!match) return { code: null, label: null, note: raw.trim() || null };
  const note = idx === -1 ? null : raw.slice(idx + 1).trim() || null;
  return { code: match.value, label: match.label, note };
}

/**
 * Does the scholar's starting rate sit within the seeker's budget?
 *
 * Unknown counts as a fit — the same rule `search_scholars()` applies to its own
 * salary filter (`salary_min_minor is null` passes). Rates in different periods
 * cannot be compared, so they count as *not known to fit* rather than as a fit.
 */
export function fitsBudget(
  scholar: Pick<AlternativeScholar, 'salaryMinMinor' | 'salaryPeriod'>,
  budgetMaxMinor: number | null,
  budgetPeriod: string,
): boolean {
  if (budgetMaxMinor === null) return true;
  if (scholar.salaryMinMinor === null) return true;
  if (scholar.salaryPeriod !== budgetPeriod) return false;
  return scholar.salaryMinMinor <= budgetMaxMinor;
}

/**
 * Order the candidates and keep the first `limit`.
 *
 * Sort keys, most significant first:
 *   1. **The decline reason.** `rate` → within budget first. Nothing else
 *      changes this key; a scholar is never dropped for it, only moved.
 *   2. **Verified first** (document_verified and above).
 *   3. **Where they teach.** In the enquiry's city before online — except after
 *      `out_of_area`, where the city we have is the one that just proved too far,
 *      so online comes first.
 *   4. **Search order**, unchanged.
 */
export function rankAlternatives(
  candidates: readonly Candidate[],
  opts: RankOptions,
): AlternativeScholar[] {
  const limit = opts.limit ?? ALTERNATIVES_LIMIT;

  // A scholar who teaches in the city *and* online arrives from both searches.
  // Keep one entry, at the better position for this enquiry.
  const sourceRank = (s: CandidateSource) =>
    opts.reason === 'out_of_area' ? (s === 'online' ? 0 : 1) : s === 'city' ? 0 : 1;

  const best = new Map<string, { c: Candidate; order: number }>();
  candidates.forEach((c, order) => {
    if (opts.excludeIds.has(c.scholar.id)) return;
    const prev = best.get(c.scholar.id);
    if (!prev || sourceRank(c.source) < sourceRank(prev.c.source)) {
      best.set(c.scholar.id, { c, order: prev ? Math.min(prev.order, order) : order });
    }
  });

  const keyed = [...best.values()].map(({ c, order }) => ({
    scholar: c.scholar,
    keys: [
      opts.reason === 'rate' && !fitsBudget(c.scholar, opts.budgetMaxMinor, opts.budgetPeriod)
        ? 1
        : 0,
      isVerified(c.scholar.verificationLevel) ? 0 : 1,
      sourceRank(c.source),
      order,
    ],
  }));

  keyed.sort((a, b) => {
    for (let i = 0; i < a.keys.length; i++) {
      const d = a.keys[i]! - b.keys[i]!;
      if (d !== 0) return d;
    }
    return 0;
  });

  return keyed.slice(0, limit).map((k) => k.scholar);
}

/**
 * Which searches to run for an enquiry. An online enquiry needs online
 * scholars; an in-person one needs the same city, or online as the fallback the
 * seeker can always use. Without a city there is nothing local to search.
 */
export function searchPlan(mode: string, cityId: number | null): CandidateSource[] {
  if (mode === 'online' || cityId === null) return ['online'];
  return ['city', 'online'];
}

/** The search page, pre-filtered to the same need — the "see more" link. */
export function browseHref(input: {
  serviceSlug: string | null;
  mode: string;
  citySlug: string | null;
}): string {
  const sp = new URLSearchParams();
  if (input.serviceSlug) sp.set('service', input.serviceSlug);
  if (input.mode === 'online') sp.set('mode', 'online');
  else if (input.citySlug) sp.set('city', input.citySlug);
  const qs = sp.toString();
  return qs ? `/scholars?${qs}` : '/scholars';
}

/** States where the seeker is shown alternatives on the enquiry page. */
export function showsAlternatives(
  status: BookingStatus,
  createdAt: string,
  now: number = Date.now(),
): boolean {
  if (status === 'declined' || status === 'expired') return true;
  if (status !== 'pending') return false;
  return now - new Date(createdAt).getTime() >= SEEKER_NUDGE_HOURS * 3_600_000;
}

/** docs/03 UF-1. The SQL defaults in migration 0045 carry the same numbers. */
export const SCHOLAR_NUDGE_HOURS = 48;
export const SEEKER_NUDGE_HOURS = 72;

/** "A", "A and B", "A, B and C". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The decline notification — honest about whether there is anything to see. */
export function declineNotificationCopy(serviceName: string, count: number): string {
  if (count === 0) {
    return `Your enquiry about ${serviceName} was declined. You can browse other scholars who offer it from the enquiry.`;
  }
  const who = count === 1 ? 'another scholar' : `${count} other scholars`;
  return `Your enquiry about ${serviceName} was declined. We have suggested ${who} who offer ${serviceName} — open the enquiry to see them.`;
}

/**
 * The 72-hour message to the seeker. Names only — public profile facts — so the
 * notification and the email it queues stay TS-1 safe.
 */
export function seekerNudgeCopy(input: {
  scholarName: string;
  serviceName: string;
  alternatives: readonly Pick<AlternativeScholar, 'fullName'>[];
}): { title: string; body: string } {
  const { scholarName, serviceName, alternatives } = input;
  const waiting = `${scholarName} has not replied to your enquiry about ${serviceName} yet.`;
  if (alternatives.length === 0) {
    return {
      title: 'Still waiting for a reply',
      body: `${waiting} Your enquiry stays open, and you can ask another scholar who offers ${serviceName} at the same time.`,
    };
  }
  const n = alternatives.length;
  return {
    title:
      n === 1
        ? 'Still waiting? A scholar who could help'
        : `Still waiting? ${n} scholars who could help`,
    body: `${waiting} ${n === 1 ? 'Another scholar who offers it' : 'Other scholars who offer it'}: ${joinNames(
      alternatives.map((a) => a.fullName),
    )}. Your enquiry stays open while you look.`,
  };
}

/**
 * The sentence above the suggestions. Says why they are there, and — where the
 * decline reason changed the order — how, so "starting with online scholars"
 * after an out-of-area decline reads as listening rather than as chance.
 */
export function alternativesIntro(input: {
  status: BookingStatus;
  reason: DeclineReasonCode | null;
  /** `online` enquiries only ever get online suggestions, so there is no order to explain. */
  mode: string;
  counterpartyName: string;
  serviceName: string;
  /** How many are shown. With none, the sentence must not say "these scholars". */
  count: number;
}): string {
  const { status, reason, mode, counterpartyName, serviceName, count } = input;
  const shaped =
    reason === 'out_of_area' && mode !== 'online'
      ? ', starting with those who teach online'
      : reason === 'rate'
        ? ', starting with those whose rates fit your budget'
        : '';

  const these =
    count === 0
      ? ''
      : ` ${count === 1 ? 'This scholar also offers' : 'These scholars also offer'} ${serviceName}${shaped}.`;

  if (status === 'declined') return `${counterpartyName} could not take this on.${these}`;
  if (status === 'expired') return `This enquiry expired without a reply.${these}`;
  return `Still waiting for ${counterpartyName}? Your enquiry stays open, and you can ask someone else at the same time.${these}`;
}
