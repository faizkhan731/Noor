import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * `Authorization: Bearer <secret>`, compared without leaking the answer in the
 * timing.
 *
 * Both cron routes did `provided !== \`Bearer ${secret}\``. JavaScript's `!==` on
 * strings short-circuits at the first differing byte, so the time it takes to answer
 * is a function of how many leading characters the caller guessed correctly. That is
 * the classic side channel, and the usual dismissal — "network jitter dominates" — is
 * true of one request and not of a few thousand averaged, which is what an attacker
 * with a script has.
 *
 * Two details matter more than reaching for `timingSafeEqual`:
 *
 *   1. **`timingSafeEqual` throws on a length mismatch**, which reintroduces the leak
 *      it exists to remove: a caller learns the secret's length from whether they get
 *      a 500 or a 404. Both sides are therefore hashed to a fixed 32 bytes first, so
 *      the comparison is always over equal-length buffers and the length of the input
 *      is no longer observable.
 *   2. **A missing header must not become the string `'null'`** and must not skip the
 *      comparison. It is hashed like any other value, so an absent header costs the
 *      same as a wrong one.
 *
 * The route decides what to do with `false`. Both currently answer 404 rather than
 * 401, which is deliberate: an unauthenticated caller learns nothing about whether
 * the endpoint exists.
 */
export function bearerMatches(header: string | null | undefined, secret: string): boolean {
  // An unset or blank secret is never a match. The routes refuse with a 503 before
  // reaching here — this is the second line, so that a future caller which forgets
  // that check fails closed rather than accepting `Bearer `.
  if (!secret) return false;

  const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest();

  return timingSafeEqual(digest(header ?? ''), digest(`Bearer ${secret}`));
}
