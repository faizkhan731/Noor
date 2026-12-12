import { randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { decryptToken, encryptToken } from '@/lib/google/crypto';
import {
  deriveStateKey,
  newNonce,
  newPkceVerifier,
  pkceChallenge,
  signState,
  STATE_TTL_SEC,
  verifyState,
} from '@/lib/google/state';

const key = randomBytes(32);
const USER = '11111111-1111-4111-8111-111111111101';

describe('refresh-token encryption', () => {
  it('round-trips and is versioned with a random IV', () => {
    const a = encryptToken('1//refresh-token', key, USER);
    const b = encryptToken('1//refresh-token', key, USER);
    expect(a.startsWith('v1.')).toBe(true);
    expect(a).not.toBe(b);
    expect(a).not.toContain('refresh-token');
    expect(decryptToken(a, key, USER)).toBe('1//refresh-token');
  });

  it('detects tampering in any part', () => {
    const [v, iv, ct, tag] = encryptToken('secret', key, USER).split('.');
    const flip = (s: string) => (s[0] === 'A' ? 'B' : 'A') + s.slice(1);
    for (const bad of [
      `${v}.${flip(iv!)}.${ct}.${tag}`,
      `${v}.${iv}.${flip(ct!)}.${tag}`,
      `${v}.${iv}.${ct}.${flip(tag!)}`,
    ]) {
      expect(() => decryptToken(bad, key, USER)).toThrow('could not decrypt');
    }
  });

  it('rejects a wrong key, a different owner, and malformed or unknown-version payloads', () => {
    const enc = encryptToken('secret', key, USER);
    expect(() => decryptToken(enc, randomBytes(32), USER)).toThrow();
    expect(() => decryptToken(enc, key, 'someone-else')).toThrow();
    expect(() => decryptToken('v2.a.b.c', key, USER)).toThrow();
    expect(() => decryptToken('garbage', key, USER)).toThrow();
    expect(() => decryptToken(`${enc}.extra`, key, USER)).toThrow();
  });

  it('refuses a key that is not 32 bytes and never echoes the secret in errors', () => {
    expect(() => encryptToken('x', randomBytes(16), USER)).toThrow();
    try {
      decryptToken('v1.a.b.c', key, USER);
    } catch (e) {
      expect(String(e)).not.toContain('secret');
    }
  });
});

describe('oauth state', () => {
  const skey = deriveStateKey(key);
  const now = Date.UTC(2026, 0, 1);

  it('verifies for the same user and nonce', () => {
    const nonce = newNonce();
    const state = signState({ userId: USER, nonce, now }, skey);
    expect(verifyState(state, { userId: USER, nonce, now }, skey)).toEqual({ ok: true });
  });

  it('is bound to the signed-in user', () => {
    const nonce = newNonce();
    const state = signState({ userId: USER, nonce, now }, skey);
    expect(verifyState(state, { userId: 'attacker', nonce, now }, skey)).toEqual({
      ok: false,
      reason: 'user',
    });
  });

  it('expires', () => {
    const nonce = newNonce();
    const state = signState({ userId: USER, nonce, now }, skey);
    const later = now + (STATE_TTL_SEC + 1) * 1000;
    expect(verifyState(state, { userId: USER, nonce, now: later }, skey)).toEqual({
      ok: false,
      reason: 'expired',
    });
  });

  it('is single-use: with the cookie nonce consumed or different it fails', () => {
    const nonce = newNonce();
    const state = signState({ userId: USER, nonce, now }, skey);
    expect(verifyState(state, { userId: USER, nonce: undefined, now }, skey)).toEqual({
      ok: false,
      reason: 'nonce',
    });
    expect(verifyState(state, { userId: USER, nonce: newNonce(), now }, skey)).toEqual({
      ok: false,
      reason: 'nonce',
    });
  });

  it('rejects forgery, edits and a different key', () => {
    const nonce = newNonce();
    const state = signState({ userId: USER, nonce, now }, skey);
    const [payload] = state.split('.');
    expect(verifyState(`${payload}.AAAA`, { userId: USER, nonce, now }, skey)).toMatchObject({
      ok: false,
      reason: 'signature',
    });
    expect(
      verifyState(state, { userId: USER, nonce, now }, deriveStateKey(randomBytes(32))),
    ).toMatchObject({ ok: false, reason: 'signature' });
    expect(verifyState('nope', { userId: USER, nonce, now }, skey)).toMatchObject({
      ok: false,
      reason: 'malformed',
    });
  });

  it('PKCE challenge is the S256 of the verifier (RFC 7636 test vector)', () => {
    expect(pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
    expect(newPkceVerifier().length).toBeGreaterThanOrEqual(43);
  });
});
