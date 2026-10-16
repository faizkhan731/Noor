import { describe, expect, it } from 'vitest';

import { bearerMatches } from '../../src/lib/security/bearer';

/**
 * The cron routes are the only endpoints on the platform whose sole gate is a shared
 * secret: they call `service_role` RPCs, so getting past this header is getting past
 * everything. The properties asserted here are the ones a `!==` comparison did not
 * have.
 */

const SECRET = 'a-real-looking-cron-secret-0123456789';

describe('bearerMatches', () => {
  it('accepts the exact header Vercel Cron sends', () => {
    expect(bearerMatches(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });

  it('rejects everything else', () => {
    for (const header of [
      `Bearer ${SECRET} `, // trailing space
      ` Bearer ${SECRET}`,
      `bearer ${SECRET}`, // the scheme is case-insensitive in RFC 7235; we are stricter on purpose
      `Bearer ${SECRET}x`,
      `Bearer ${SECRET.slice(0, -1)}`,
      SECRET,
      'Bearer',
      'Bearer ',
      'Basic ' + Buffer.from(SECRET).toString('base64'),
    ]) {
      expect(bearerMatches(header, SECRET), `accepted ${JSON.stringify(header)}`).toBe(false);
    }
  });

  it('does not throw on a length mismatch', () => {
    /*
      `timingSafeEqual` throws `ERR_CRYPTO_TIMING_SAFE_EQUAL_DATA_LENGTH` on unequal
      buffers, which would turn a wrong-length guess into a 500 and a right-length
      guess into a 404 — leaking the secret's length, the thing the function exists to
      avoid leaking. Hashing both sides to 32 bytes first is what prevents it.
    */
    expect(() => bearerMatches('x', SECRET)).not.toThrow();
    expect(() => bearerMatches('x'.repeat(10_000), SECRET)).not.toThrow();
    expect(bearerMatches('x', SECRET)).toBe(false);
  });

  it('treats a missing header as a wrong one, not as a skip', () => {
    expect(bearerMatches(null, SECRET)).toBe(false);
    expect(bearerMatches(undefined, SECRET)).toBe(false);
    expect(bearerMatches('', SECRET)).toBe(false);
  });

  it('fails closed on an empty secret, so `Bearer ` is never a valid credential', () => {
    // The routes answer 503 before calling this. The second line matters because the
    // next caller may not.
    expect(bearerMatches('Bearer ', '')).toBe(false);
    expect(bearerMatches('Bearer', '')).toBe(false);
    expect(bearerMatches(null, '')).toBe(false);
  });
});
