import 'server-only';

import { hashIdentifier, rateLimiter, type RateLimiter } from '@/lib/rate-limit';
import { retryAfterMinutes } from '@/lib/rate-limit/retry';

/**
 * Per-identifier OTP limits — the half of docs/09 §3 and §9 that was missing.
 *
 * `createAction` limits these actions per **IP**, and that stays: it is what
 * bounds one machine. But an IP limit says nothing about the *account* being
 * attacked. Brute-forcing a 6-digit code from a pool of addresses gets five
 * guesses per address per window against the same inbox, and code requests to
 * one victim's email or phone could be sprayed from many IPs — a mailbox flood,
 * or on SMS a bill. docs/09 specifies "3 per 15 min per ip+email" for requests
 * and "5 attempts / 15 min / email" for verification; this is the identifier
 * dimension of both.
 *
 * Applied inside the handler rather than through `createAction`'s scoped limit,
 * deliberately. A scoped limit is keyed `ip:<hash>:<scope>`, i.e. per
 * (IP, identifier) *pair* — rotating IPs would still buy a fresh budget against
 * the same account. And `scopeBy` sees input before Zod, so `A@x.com` and
 * `a@x.com ` would be two budgets; here the value is the parsed, normalised one.
 */

type Spec = { bucket: string; limit: number; windowSec: number };

export const OTP_IDENTIFIER_LIMITS = {
  /** docs/09 §3 — three codes per 15 minutes to one address. */
  requestEmail: { bucket: 'otp:request:email-id', limit: 3, windowSec: 15 * 60 },
  /** Tighter window for SMS, matching `BUCKETS.otpRequestSms`: an SMS costs money. */
  requestPhone: { bucket: 'otp:request:phone-id', limit: 3, windowSec: 30 * 60 },
  /** docs/09 §9 — five verification attempts per 15 minutes per account. */
  verify: { bucket: 'otp:verify:id', limit: 5, windowSec: 15 * 60 },
} as const satisfies Record<string, Spec>;

export type OtpIdentity = { channel: 'email'; email: string } | { channel: 'phone'; phone: string };

/**
 * One canonical string per account, whichever way it was typed.
 *
 * The schemas already lower-case emails and strip phone formatting, but this is
 * the rate-limit key, so it re-normalises rather than trusting every caller to
 * have parsed first: a budget that can be split by casing or a `+` is not one.
 */
export function normaliseOtpIdentity(identity: OtpIdentity): string {
  if (identity.channel === 'email') {
    return `email:${identity.email.trim().toLowerCase()}`;
  }
  return `phone:${identity.phone.replace(/\D/g, '')}`;
}

/**
 * The stored rate-limit identifier. Hashed with the same salt as IPs: an email
 * address or phone number in `rate_limits.identifier` is personal data the table
 * has no business holding (docs/04 §5).
 */
export function otpIdentityKey(identity: OtpIdentity): string {
  return `id:${hashIdentifier(normaliseOtpIdentity(identity))}`;
}

export type IdentifierVerdict = { allowed: true } | { allowed: false; retryInMinutes: number };

/**
 * Consume one unit of the identifier budget. **Fails closed**: a limiter error
 * or a throw (an unset salt in production, a dropped connection) denies, for
 * the same reason `PostgresRateLimiter` does — the protection must not vanish
 * exactly when the system is unhealthy.
 */
export async function checkOtpIdentifierLimit(
  kind: 'request' | 'verify',
  identity: OtpIdentity,
  limiter: RateLimiter = rateLimiter,
): Promise<IdentifierVerdict> {
  const spec: Spec =
    kind === 'verify'
      ? OTP_IDENTIFIER_LIMITS.verify
      : identity.channel === 'phone'
        ? OTP_IDENTIFIER_LIMITS.requestPhone
        : OTP_IDENTIFIER_LIMITS.requestEmail;

  try {
    const result = await limiter.check(
      spec.bucket,
      otpIdentityKey(identity),
      spec.limit,
      spec.windowSec,
    );
    if (result.allowed) return { allowed: true };
    // The limiter is a rolling window (migration 0047), so `resetAt` is when the
    // oldest counted request leaves it — not the end of a clock quarter-hour.
    // Minutes are always the right unit here: no OTP window exceeds 30.
    return { allowed: false, retryInMinutes: retryAfterMinutes(result.resetAt) };
  } catch (err) {
    console.error('[auth.otp-limits] identifier check failed, denying:', err);
    return { allowed: false, retryInMinutes: Math.ceil(spec.windowSec / 60) };
  }
}
