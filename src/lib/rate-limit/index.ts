import 'server-only';

import { createHash } from 'node:crypto';

import { createAdminClient } from '@/lib/supabase/admin';

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
};

export interface RateLimiter {
  check(
    bucket: string,
    identifier: string,
    limit: number,
    windowSec: number,
  ): Promise<RateLimitResult>;
}

/**
 * Named buckets, defined once.
 *
 * Limits scattered across call sites drift, and nobody can answer "what are our
 * limits?" without grepping. These mirror docs/08 §6.
 */
export const BUCKETS = {
  otpRequest: { bucket: 'otp:email', limit: 3, windowSec: 15 * 60 },
  // Separate bucket and a tighter limit than email. An SMS costs real money on a
  // real provider, so an abused phone endpoint is a bill as well as a nuisance —
  // and unlike email there is no free retry.
  otpRequestSms: { bucket: 'otp:sms', limit: 3, windowSec: 30 * 60 },
  otpVerify: { bucket: 'otp:verify', limit: 5, windowSec: 15 * 60 },
  oauthStart: { bucket: 'oauth:start', limit: 10, windowSec: 60 },
  roleSelect: { bucket: 'role:select', limit: 5, windowSec: 60 * 60 },
  bookingCreate: { bucket: 'booking:create', limit: 5, windowSec: 24 * 60 * 60 },
  bookingPair: { bucket: 'booking:pair', limit: 2, windowSec: 24 * 60 * 60 },
  messageSend: { bucket: 'message:send', limit: 60, windowSec: 60 * 60 },
  contact: { bucket: 'contact', limit: 3, windowSec: 60 * 60 },
  upload: { bucket: 'upload', limit: 20, windowSec: 60 * 60 },
  report: { bucket: 'report', limit: 10, windowSec: 24 * 60 * 60 },
  lessonStart: { bucket: 'lesson:start', limit: 20, windowSec: 60 * 60 },
  googleDisconnect: { bucket: 'google:disconnect', limit: 10, windowSec: 60 * 60 },
  accountDelete: { bucket: 'account:delete', limit: 3, windowSec: 24 * 60 * 60 },
} as const;

export type BucketName = keyof typeof BUCKETS;

/**
 * Postgres implementation. The atomic check lives in `check_rate_limit()` —
 * doing read-then-write here would let concurrent requests race past the limit.
 *
 * **A rolling window** (migration 0047), not a clock-aligned one: `limit` hits
 * in any `windowSec`-second span, wherever it starts. The fixed window it
 * replaced (0011) reset on the clock, so a burst straddling a boundary got twice
 * the limit. Only allowed hits are recorded, and `resetAt` is when the next slot
 * frees — the oldest counted hit leaving the window — so a caller can tell the
 * user how long to actually wait (`./retry.ts`).
 */
class PostgresRateLimiter implements RateLimiter {
  async check(
    bucket: string,
    identifier: string,
    limit: number,
    windowSec: number,
  ): Promise<RateLimitResult> {
    const db = createAdminClient();
    const { data, error } = await db.rpc('check_rate_limit', {
      p_bucket: bucket,
      p_identifier: identifier,
      p_limit: limit,
      p_window_sec: windowSec,
    });

    if (error || !data?.[0]) {
      // Fail CLOSED. A limiter that opens up when the database is unreachable
      // removes the protection precisely when the system is already unhealthy —
      // which is when an abusive client is most likely to be the cause.
      console.error('[rate-limit] check failed, denying request:', error?.message);
      return { allowed: false, remaining: 0, resetAt: new Date(Date.now() + windowSec * 1000) };
    }

    const row = data[0];
    return {
      allowed: row.allowed,
      remaining: row.remaining,
      resetAt: new Date(row.reset_at),
    };
  }
}

export const rateLimiter: RateLimiter = new PostgresRateLimiter();

/**
 * Identity for an unauthenticated caller.
 *
 * Raw IPs are never stored (docs/04 §5 `rate_limits.identifier`). The salt makes
 * the hash non-reversible against the small IPv4 space — an unsalted SHA-256 of
 * an IP address is trivially brute-forced and is still personal data.
 */
export function hashIdentifier(value: string): string {
  const salt = process.env.RATE_LIMIT_SALT;
  if (!salt) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('RATE_LIMIT_SALT must be set in production — refusing to store weak hashes.');
    }
    return `dev:${value}`;
  }
  return createHash('sha256').update(`${salt}:${value}`).digest('base64url').slice(0, 32);
}
