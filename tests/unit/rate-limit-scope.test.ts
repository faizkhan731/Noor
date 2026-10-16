import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

/**
 * The rate-limit stage of `createAction()`, and specifically the **scoped** limit.
 *
 * `docs/08-api-design.md` §3 specifies `createBooking` as "5/day/user, 2/day/user →
 * same scholar". The second half needs a limit counted per (user, scholar) pair, and
 * for three milestones it did not exist as code: `BUCKETS.bookingPair` was defined,
 * documented in §6, and consumed by nothing — so a seeker could send unlimited
 * enquiries to one scholar while staying under five a day overall. That is
 * harassment rather than load, which is why it is worth a test of its own.
 *
 * The interesting properties are all about *containment*, because `scopeBy` reads
 * input that Zod has not seen yet (stage 1 runs before stage 5, on purpose):
 *
 *   - the coarse bucket is consulted first, so it bounds how many distinct scoped
 *     keys one caller can open;
 *   - a missing, empty or non-scalar scope collapses to one shared key instead of
 *     being skipped — otherwise "omit the field" opts you out of the limit;
 *   - the key is lower-cased and truncated, so casing cannot buy a second budget
 *     and input cannot grow a primary key without bound;
 *   - a `scopeBy` that throws does not take the action down with it.
 */

const check = vi.fn();

// `create-action.ts` imports `server-only`, whose default export throws outside a
// React Server Component. Stubbed rather than removed from the module: the guard is
// load-bearing in the app (it is what stops the service key reaching a client
// bundle) and must not be relaxed to make a test runnable.
vi.mock('server-only', () => ({}));

vi.mock('@/lib/rate-limit', () => ({
  BUCKETS: {
    bookingCreate: { bucket: 'booking:create', limit: 5, windowSec: 86_400 },
    bookingPair: { bucket: 'booking:pair', limit: 2, windowSec: 86_400 },
  },
  rateLimiter: { check: (...args: unknown[]) => check(...args) },
  hashIdentifier: (value: string) => `hashed(${value})`,
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.9', 'user-agent': 'vitest' }),
}));

vi.mock('@/lib/auth/session', () => ({
  getSessionContext: async () => ({
    user: { id: 'user-1' },
    role: 'seeker',
    onboarded: true,
  }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => ({ insert: async () => ({ error: null }) }),
  }),
}));

const { createAction } = await import('@/lib/actions/create-action');

const allow = () => ({ allowed: true, remaining: 1, resetAt: new Date(Date.now() + 60_000) });
const deny = () => ({ allowed: false, remaining: 0, resetAt: new Date(Date.now() + 60_000) });

/** The action under test: the shape `createBooking` actually uses. */
function makeAction() {
  return createAction(
    {
      name: 'test.booking.create',
      schema: z.object({ scholarSlug: z.string().min(1) }),
      auth: 'authenticated',
      rateLimit: ['bookingCreate', { spec: 'bookingPair', scopeBy: (input) => input.scholarSlug }],
    },
    async () => ({ created: true }),
  );
}

/** Bucket + identifier pairs the limiter was asked about, in order. */
const calls = () => check.mock.calls.map((c) => [c[0], c[1]] as const);

beforeEach(() => {
  check.mockReset();
});

describe('a scoped rate limit narrows the identifier', () => {
  it('consults the coarse bucket first, then the pair bucket', async () => {
    check.mockImplementation(async () => allow());
    const result = await makeAction()({ scholarSlug: 'hafiz-bilal-ahmed' });

    expect(result.ok).toBe(true);
    expect(calls()).toEqual([
      ['booking:create', 'user:user-1'],
      ['booking:pair', 'user:user-1:hafiz-bilal-ahmed'],
    ]);
  });

  it('passes each bucket its own limit and window', async () => {
    check.mockImplementation(async () => allow());
    await makeAction()({ scholarSlug: 'a-scholar' });

    expect(check.mock.calls[0].slice(2)).toEqual([5, 86_400]);
    expect(check.mock.calls[1].slice(2)).toEqual([2, 86_400]);
  });

  it('two enquiries to different scholars are two different pair budgets', async () => {
    check.mockImplementation(async () => allow());
    const action = makeAction();
    await action({ scholarSlug: 'scholar-one' });
    await action({ scholarSlug: 'scholar-two' });

    const pairKeys = calls()
      .filter(([bucket]) => bucket === 'booking:pair')
      .map(([, id]) => id);
    expect(pairKeys).toEqual(['user:user-1:scholar-one', 'user:user-1:scholar-two']);
  });

  it('denies when the pair bucket is exhausted even though the coarse one allows', async () => {
    check.mockImplementation(async (bucket: string) =>
      bucket === 'booking:pair' ? deny() : allow(),
    );

    const result = await makeAction()({ scholarSlug: 'hafiz-bilal-ahmed' });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('RATE_LIMITED');
  });

  it('stops at the coarse bucket, so a denied request costs one check not two', async () => {
    check.mockImplementation(async () => deny());
    await makeAction()({ scholarSlug: 'hafiz-bilal-ahmed' });

    expect(calls()).toEqual([['booking:create', 'user:user-1']]);
  });
});

describe('the refusal message names the real wait', () => {
  // Migration 0047 made the limiter a rolling window, so `resetAt` is when the
  // caller's oldest counted hit leaves it — for a day-long bucket, potentially
  // most of a day. The message follows it rather than a clock boundary.
  const denyIn = (ms: number) => ({
    allowed: false,
    remaining: 0,
    resetAt: new Date(Date.now() + ms),
  });

  it('in minutes for a short wait', async () => {
    check.mockImplementation(async () => denyIn(14 * 60_000 + 30_000));
    const result = await makeAction()({ scholarSlug: 'a-scholar' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toBe('Too many attempts. Please try again in about 15 minutes.');
    }
  });

  it('in hours for a day-long bucket, never "about 1213 minutes"', async () => {
    check.mockImplementation(async () => denyIn(20 * 60 * 60_000 + 13 * 60_000));
    const result = await makeAction()({ scholarSlug: 'a-scholar' });
    if (!result.ok) {
      expect(result.error.message).toBe('Too many attempts. Please try again in about 20 hours.');
    }
    expect(result.ok).toBe(false);
  });

  it('uses the wait of the rule that refused, not the first rule', async () => {
    check.mockImplementation(async (bucket: string) =>
      bucket === 'booking:pair' ? denyIn(3 * 60 * 60_000) : allow(),
    );
    const result = await makeAction()({ scholarSlug: 'a-scholar' });
    if (!result.ok) expect(result.error.message).toContain('about 3 hours');
    expect(result.ok).toBe(false);
  });
});

describe('an unusable scope collapses rather than opting out', () => {
  it.each([
    ['a missing field', {}],
    ['an empty string', { scholarSlug: '' }],
    ['whitespace only', { scholarSlug: '   ' }],
    ['a non-scalar', { scholarSlug: { nested: true } }],
    ['null', { scholarSlug: null }],
  ])('%s still counts, against a shared key', async (_label, input) => {
    check.mockImplementation(async () => allow());
    // Cast because the point is input Zod has not validated — the rate limit runs
    // before validation, which is exactly the case being defended.
    await makeAction()(input as { scholarSlug: string });

    expect(calls()[1]).toEqual(['booking:pair', 'user:user-1:unspecified']);
  });

  it('does not let a scopeBy that throws take the action with it', async () => {
    check.mockImplementation(async () => allow());
    const action = createAction(
      {
        name: 'test.throwing.scope',
        schema: z.object({ slug: z.string() }),
        rateLimit: [
          {
            spec: 'bookingPair',
            scopeBy: () => {
              throw new Error('malformed input');
            },
          },
        ],
      },
      async () => ({ created: true }),
    );

    const result = await action({ slug: 'x' });

    expect(result.ok).toBe(true);
    expect(calls()).toEqual([['booking:pair', 'user:user-1:unspecified']]);
  });
});

describe('the scope key cannot be used to buy a second budget', () => {
  it('is case-insensitive', async () => {
    check.mockImplementation(async () => allow());
    const action = makeAction();
    await action({ scholarSlug: 'Hafiz-Bilal-Ahmed' });
    await action({ scholarSlug: 'hafiz-bilal-ahmed' });

    const pairKeys = calls()
      .filter(([bucket]) => bucket === 'booking:pair')
      .map(([, id]) => id);
    expect(new Set(pairKeys).size).toBe(1);
  });

  it('is truncated, so input cannot grow a primary key without bound', async () => {
    check.mockImplementation(async () => allow());
    await makeAction()({ scholarSlug: 'x'.repeat(500) });

    const [, identifier] = calls()[1];
    expect(identifier).toBe(`user:user-1:${'x'.repeat(64)}`);
  });
});

describe('an unscoped limit is unchanged', () => {
  it('uses the bare identifier, and a single spec still works', async () => {
    check.mockImplementation(async () => allow());
    const action = createAction(
      { name: 'test.single', schema: z.object({}), rateLimit: 'bookingCreate' },
      async () => ({ done: true }),
    );

    await action({});
    expect(calls()).toEqual([['booking:create', 'user:user-1']]);
  });

  it('accepts an inline spec, by ip when asked', async () => {
    check.mockImplementation(async () => allow());
    const action = createAction(
      {
        name: 'test.inline',
        schema: z.object({}),
        auth: 'public',
        rateLimit: { bucket: 'custom', limit: 7, windowSec: 30 },
        rateLimitBy: 'ip',
      },
      async () => ({ done: true }),
    );

    await action({});
    expect(check).toHaveBeenCalledWith('custom', 'ip:hashed(203.0.113.9)', 7, 30);
  });
});
