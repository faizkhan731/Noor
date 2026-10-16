/**
 * "Try again in about …" — the one place a rate-limit wait becomes words.
 *
 * Pure and dependency-free (no `server-only`) so it is unit-testable; the
 * limiter itself lives in `./index.ts`.
 *
 * `resetAt` comes from `check_rate_limit()`, which since migration 0047 is a
 * rolling window: it is the moment enough of the caller's oldest hits leave the
 * window for one more to fit — a real time, not the end of a clock quarter-hour.
 * For the day-long buckets (enquiries, reports, account deletion) that can be
 * many hours away, and "about 1,213 minutes" is not a sentence anyone should be
 * handed, so anything past an hour is said in hours.
 *
 * Rounded **up** for minutes — "about 1 minute" for 5 seconds, never "0" — and to
 * the nearest hour above that, never below one.
 */
export function retryAfterPhrase(resetAt: Date, now: number = Date.now()): string {
  const minutes = Math.max(1, Math.ceil((resetAt.getTime() - now) / 60_000));
  if (minutes < 60) return `about ${minutes} minute${minutes === 1 ? '' : 's'}`;
  const hours = Math.max(1, Math.round(minutes / 60));
  return `about ${hours} hour${hours === 1 ? '' : 's'}`;
}

/** Whole minutes until `resetAt`, at least 1. For messages that are always short waits. */
export function retryAfterMinutes(resetAt: Date, now: number = Date.now()): number {
  return Math.max(1, Math.ceil((resetAt.getTime() - now) / 60_000));
}
