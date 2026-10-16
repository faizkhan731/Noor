import { describe, expect, it } from 'vitest';

import { requestOtpSchema, selectRoleSchema, verifyOtpSchema } from '@/features/auth/schemas';
import { hasAtLeast, readRoleClaim } from '@/lib/auth/roles';

/**
 * Privilege escalation (docs/09 §9).
 *
 * The defence is not a check that could be forgotten — it is the input type.
 * These tests assert the enum stays closed.
 */
describe('selectRole cannot grant staff roles', () => {
  it.each(['moderator', 'admin', 'superuser', 'ADMIN', 'seeker admin'])(
    'rejects role="%s"',
    (role) => {
      expect(selectRoleSchema.safeParse({ role }).success).toBe(false);
    },
  );

  it('accepts only seeker and scholar', () => {
    expect(selectRoleSchema.safeParse({ role: 'seeker' }).success).toBe(true);
    expect(selectRoleSchema.safeParse({ role: 'scholar' }).success).toBe(true);
  });
});

describe('role claim reading', () => {
  it('defaults to the least privilege when no claim is present', () => {
    expect(readRoleClaim(null)).toBe('seeker');
    // @ts-expect-error — deliberately malformed user object
    expect(readRoleClaim({ app_metadata: {} })).toBe('seeker');
  });

  it('reads a valid claim from app_metadata', () => {
    // @ts-expect-error — partial user object is enough for this unit
    expect(readRoleClaim({ app_metadata: { user_role: 'admin' } })).toBe('admin');
  });

  it('falls back to seeker for an unrecognised claim rather than trusting it', () => {
    // @ts-expect-error — partial user object
    expect(readRoleClaim({ app_metadata: { user_role: 'root' } })).toBe('seeker');
    // @ts-expect-error — partial user object
    expect(readRoleClaim({ app_metadata: { user_role: 42 } })).toBe('seeker');
  });

  it('does NOT read the role from user_metadata, which the user can write', () => {
    // This is the escalation that matters: user_metadata is client-writable via
    // the auth API, so a role read from it would be self-assignable.
    // @ts-expect-error — partial user object
    expect(readRoleClaim({ user_metadata: { user_role: 'admin' }, app_metadata: {} })).toBe(
      'seeker',
    );
  });
});

describe('role ranking', () => {
  it('is ordered seeker < scholar < moderator < admin', () => {
    expect(hasAtLeast('admin', 'moderator')).toBe(true);
    expect(hasAtLeast('moderator', 'moderator')).toBe(true);
    expect(hasAtLeast('scholar', 'moderator')).toBe(false);
    expect(hasAtLeast('seeker', 'scholar')).toBe(false);
    expect(hasAtLeast('scholar', 'seeker')).toBe(true);
  });
});

describe('OTP input validation', () => {
  it('normalises email casing and whitespace so limits cannot be dodged by case', () => {
    const parsed = requestOtpSchema.parse({ channel: 'email', email: '  Bilal@Example.COM ' });
    expect(parsed).toMatchObject({ channel: 'email', email: 'bilal@example.com' });
  });

  it('rejects malformed email', () => {
    expect(requestOtpSchema.safeParse({ channel: 'email', email: 'not-an-email' }).success).toBe(
      false,
    );
  });

  /**
   * The channel is a discriminated union rather than two optional fields, so
   * "neither" and "both" are rejected by the schema instead of becoming a
   * runtime branch in the handler.
   */
  it('requires a channel, and requires the matching identifier', () => {
    expect(requestOtpSchema.safeParse({}).success).toBe(false);
    expect(requestOtpSchema.safeParse({ email: 'a@b.co' }).success).toBe(false);
    expect(requestOtpSchema.safeParse({ channel: 'phone', email: 'a@b.co' }).success).toBe(false);
    expect(requestOtpSchema.safeParse({ channel: 'email', phone: '919820011223' }).success).toBe(
      false,
    );
  });

  it.each([
    ['+91 98200 11223', '919820011223'],
    ['919820011223', '919820011223'],
    ['+1 (415) 212-7777', '14152127777'],
    ['  +44-7700-900123  ', '447700900123'],
  ])('accepts %s as written and normalises it to %s', (input, expected) => {
    // People paste numbers as they read them. Rejecting a space teaches nothing,
    // so punctuation is stripped before validation rather than after.
    const parsed = requestOtpSchema.parse({ channel: 'phone', phone: input });
    expect(parsed).toMatchObject({ channel: 'phone', phone: expected });
  });

  it.each(['', '123', '0912345678', 'not-a-number', '+91 98200 1122 3344 5566'])(
    'rejects %s as a phone number',
    (bad) => {
      // A leading zero is rejected because E.164 has no country code starting 0 —
      // it is the single most common paste error (a national trunk prefix).
      expect(requestOtpSchema.safeParse({ channel: 'phone', phone: bad }).success).toBe(false);
    },
  );

  it.each(['12345', '1234567', 'abcdef', '12 34 56', '', '12345a'])(
    'rejects code "%s"',
    (token) => {
      expect(verifyOtpSchema.safeParse({ channel: 'email', email: 'a@b.com', token }).success).toBe(
        false,
      );
    },
  );

  it('accepts exactly six digits on either channel', () => {
    expect(
      verifyOtpSchema.safeParse({ channel: 'email', email: 'a@b.com', token: '123456' }).success,
    ).toBe(true);
    expect(
      verifyOtpSchema.safeParse({ channel: 'phone', phone: '919820011223', token: '123456' })
        .success,
    ).toBe(true);
  });
});
