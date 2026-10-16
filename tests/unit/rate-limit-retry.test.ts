import { describe, expect, it } from 'vitest';

import { retryAfterMinutes, retryAfterPhrase } from '@/lib/rate-limit/retry';

/**
 * The words a rate-limited user reads (migration 0047).
 *
 * The limiter is a rolling window, so `resetAt` is the moment the caller's
 * oldest counted hit leaves it — anywhere from seconds to a day away. Before,
 * it was the end of a clock window and the message always said minutes; on a
 * day-long bucket that was "about 1213 minutes".
 */

const NOW = Date.UTC(2026, 9, 16, 10, 14, 59);
const at = (ms: number) => new Date(NOW + ms);

describe('retryAfterMinutes', () => {
  it('never says zero — a wait of seconds is "1 minute"', () => {
    expect(retryAfterMinutes(at(5_000), NOW)).toBe(1);
    expect(retryAfterMinutes(at(-5_000), NOW)).toBe(1);
  });

  it('rounds up, so the user does not come back too early', () => {
    expect(retryAfterMinutes(at(61_000), NOW)).toBe(2);
    expect(retryAfterMinutes(at(5 * 60_000), NOW)).toBe(5);
  });
});

describe('retryAfterPhrase', () => {
  it('speaks in minutes under an hour, singular and plural', () => {
    expect(retryAfterPhrase(at(30_000), NOW)).toBe('about 1 minute');
    expect(retryAfterPhrase(at(14 * 60_000 + 1), NOW)).toBe('about 15 minutes');
    expect(retryAfterPhrase(at(59 * 60_000), NOW)).toBe('about 59 minutes');
  });

  it('switches to hours for the day-long buckets', () => {
    expect(retryAfterPhrase(at(60 * 60_000), NOW)).toBe('about 1 hour');
    expect(retryAfterPhrase(at(20 * 60 * 60_000 + 13 * 60_000), NOW)).toBe('about 20 hours');
    expect(retryAfterPhrase(at(24 * 60 * 60_000), NOW)).toBe('about 24 hours');
  });
});
