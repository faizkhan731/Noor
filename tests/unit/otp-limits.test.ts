import { describe, expect, it, vi } from 'vitest';

/**
 * Per-identifier OTP limits (docs/09 §3, §9).
 *
 * The wrapper limits these actions per IP. That bounds one machine and nothing
 * else: a guesser rotating IPs got five fresh attempts each time against the
 * same account's code, and one victim's inbox or SMS bill could be flooded from
 * a pool of addresses. These are the account-side half — and the properties
 * that matter are that the key cannot be split by formatting, never stores the
 * raw address, and that a broken limiter denies rather than allows.
 */

// `otp-limits.ts` imports `server-only`, whose default export throws outside a
// React Server Component. Stubbed, not removed: the guard is load-bearing in the
// app.
vi.mock('server-only', () => ({}));
vi.mock('@/lib/rate-limit', () => ({
  rateLimiter: { check: vi.fn() },
  hashIdentifier: (value: string) => `hashed(${value})`,
}));

const { OTP_IDENTIFIER_LIMITS, checkOtpIdentifierLimit, normaliseOtpIdentity, otpIdentityKey } =
  await import('@/features/auth/otp-limits');

function limiter(result: { allowed: boolean; resetInMs?: number } | Error) {
  return {
    check: vi.fn(async () => {
      if (result instanceof Error) throw result;
      return {
        allowed: result.allowed,
        remaining: result.allowed ? 1 : 0,
        resetAt: new Date(Date.now() + (result.resetInMs ?? 10 * 60_000)),
      };
    }),
  };
}

describe('normaliseOtpIdentity', () => {
  it('folds case and whitespace out of an email, so casing cannot buy a second budget', () => {
    expect(normaliseOtpIdentity({ channel: 'email', email: ' Aisha@Example.TEST ' })).toBe(
      'email:aisha@example.test',
    );
  });

  it('reduces a phone number to digits, however it was formatted', () => {
    const a = normaliseOtpIdentity({ channel: 'phone', phone: '+91 98200-11223' });
    const b = normaliseOtpIdentity({ channel: 'phone', phone: '919820011223' });
    expect(a).toBe('phone:919820011223');
    expect(a).toBe(b);
  });

  it('keeps the channels apart', () => {
    expect(normaliseOtpIdentity({ channel: 'phone', phone: '12345678' })).not.toBe(
      normaliseOtpIdentity({ channel: 'email', email: '12345678' }),
    );
  });
});

describe('otpIdentityKey', () => {
  it('hashes the identifier — rate_limits never holds a raw email or phone', () => {
    expect(otpIdentityKey({ channel: 'email', email: 'a@b.test' })).toBe(
      'id:hashed(email:a@b.test)',
    );
  });
});

describe('checkOtpIdentifierLimit', () => {
  it('uses the docs/09 numbers: 3 requests and 5 verifications per 15 minutes', () => {
    expect(OTP_IDENTIFIER_LIMITS.requestEmail).toMatchObject({ limit: 3, windowSec: 900 });
    expect(OTP_IDENTIFIER_LIMITS.verify).toMatchObject({ limit: 5, windowSec: 900 });
    // SMS costs money: never looser than email.
    expect(OTP_IDENTIFIER_LIMITS.requestPhone.windowSec).toBeGreaterThanOrEqual(
      OTP_IDENTIFIER_LIMITS.requestEmail.windowSec,
    );
  });

  it('picks the bucket by kind and channel, keyed by the account rather than the IP', async () => {
    const l = limiter({ allowed: true });
    await checkOtpIdentifierLimit('request', { channel: 'email', email: 'A@b.test' }, l);
    await checkOtpIdentifierLimit('request', { channel: 'phone', phone: '+91 90000 00001' }, l);
    await checkOtpIdentifierLimit('verify', { channel: 'email', email: 'a@b.test' }, l);

    expect(l.check.mock.calls).toEqual([
      ['otp:request:email-id', 'id:hashed(email:a@b.test)', 3, 900],
      ['otp:request:phone-id', 'id:hashed(phone:919000000001)', 3, 1800],
      ['otp:verify:id', 'id:hashed(email:a@b.test)', 5, 900],
    ]);
  });

  it('allows while the budget lasts', async () => {
    await expect(
      checkOtpIdentifierLimit(
        'verify',
        { channel: 'email', email: 'a@b.test' },
        limiter({ allowed: true }),
      ),
    ).resolves.toEqual({ allowed: true });
  });

  it('denies once it is spent, with a whole-minute retry hint', async () => {
    await expect(
      checkOtpIdentifierLimit(
        'verify',
        { channel: 'email', email: 'a@b.test' },
        limiter({ allowed: false, resetInMs: 61_000 }),
      ),
    ).resolves.toEqual({ allowed: false, retryInMinutes: 2 });
  });

  it('reports the rolling-window wait, not the length of the window', async () => {
    // Migration 0047: the limiter is a sliding window, so a denial four minutes
    // after the oldest of three requests frees a slot in eleven, not fifteen —
    // and certainly not "whenever the clock next reaches a quarter-hour".
    await expect(
      checkOtpIdentifierLimit(
        'request',
        { channel: 'email', email: 'a@b.test' },
        limiter({ allowed: false, resetInMs: 11 * 60_000 - 500 }),
      ),
    ).resolves.toEqual({ allowed: false, retryInMinutes: 11 });
  });

  it('never tells the user to wait zero minutes', async () => {
    await expect(
      checkOtpIdentifierLimit(
        'verify',
        { channel: 'phone', phone: '+91 90000 00001' },
        limiter({ allowed: false, resetInMs: 2_000 }),
      ),
    ).resolves.toEqual({ allowed: false, retryInMinutes: 1 });
  });

  it('fails CLOSED when the limiter throws', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(
      checkOtpIdentifierLimit(
        'request',
        { channel: 'email', email: 'a@b.test' },
        limiter(new Error('connection refused')),
      ),
    ).resolves.toMatchObject({ allowed: false });
    spy.mockRestore();
  });

  it('fails closed with a retry hint as long as the whole window', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(
      checkOtpIdentifierLimit(
        'request',
        { channel: 'phone', phone: '+91 90000 00001' },
        limiter(new Error('connection refused')),
      ),
    ).resolves.toEqual({ allowed: false, retryInMinutes: 30 });
    spy.mockRestore();
  });
});
