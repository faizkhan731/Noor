import 'server-only';

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import { deriveSigningKey } from './crypto';

/**
 * The OAuth `state` and PKCE helpers.
 *
 * `state` = base64url(JSON{u: userId, n: nonce, e: expiry}) + "." + HMAC. It is
 * bound to the signed-in user and to a nonce that is ALSO held in an httpOnly
 * cookie set at the start of the flow; the callback requires both to match and
 * clears the cookie, which is what makes it single-use — a replayed callback no
 * longer has the cookie. The signature stops anyone forging or editing it.
 */
/** The httpOnly cookie carrying `nonce.verifier.returnPath` between connect and callback. */
export const OAUTH_COOKIE = 'noor_google_oauth';

export const STATE_TTL_SEC = 10 * 60;

const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');
const sign = (payload: string, key: Buffer) => createHmac('sha256', key).update(payload).digest();

export function newNonce(): string {
  return randomBytes(18).toString('base64url');
}

export function signState(
  input: { userId: string; nonce: string; now?: number },
  key: Buffer,
): string {
  const now = input.now ?? Date.now();
  const payload = b64(
    JSON.stringify({ u: input.userId, n: input.nonce, e: Math.floor(now / 1000) + STATE_TTL_SEC }),
  );
  return `${payload}.${b64(sign(payload, key))}`;
}

export type StateCheck =
  { ok: true } | { ok: false; reason: 'malformed' | 'signature' | 'user' | 'nonce' | 'expired' };

export function verifyState(
  state: string,
  expected: { userId: string; nonce: string | null | undefined; now?: number },
  key: Buffer,
): StateCheck {
  const [payload, sig, extra] = state.split('.');
  if (!payload || !sig || extra !== undefined) return { ok: false, reason: 'malformed' };

  const want = sign(payload, key);
  let got: Buffer;
  try {
    got = Buffer.from(sig, 'base64url');
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  if (got.length !== want.length || !timingSafeEqual(got, want)) {
    return { ok: false, reason: 'signature' };
  }

  let parsed: { u?: unknown; n?: unknown; e?: unknown };
  try {
    parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  if (
    typeof parsed.u !== 'string' ||
    typeof parsed.n !== 'string' ||
    typeof parsed.e !== 'number'
  ) {
    return { ok: false, reason: 'malformed' };
  }
  if (parsed.e < Math.floor((expected.now ?? Date.now()) / 1000)) {
    return { ok: false, reason: 'expired' };
  }
  if (parsed.u !== expected.userId) return { ok: false, reason: 'user' };
  // No cookie nonce (already consumed, or never set) can never match.
  if (!expected.nonce || parsed.n !== expected.nonce) return { ok: false, reason: 'nonce' };
  return { ok: true };
}

/** RFC 7636, S256. */
export function newPkceVerifier(): string {
  return randomBytes(48).toString('base64url');
}

export function pkceChallenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}

/** The `state` signing key: derived from the encryption key, bound to this purpose. */
export const deriveStateKey = (encryptionKey: Buffer): Buffer =>
  deriveSigningKey(encryptionKey, 'oauth-state');
