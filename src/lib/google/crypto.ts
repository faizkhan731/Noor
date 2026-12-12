import 'server-only';

import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

/**
 * AES-256-GCM for the Google refresh token at rest.
 *
 * Payload: `v1.<iv>.<ciphertext>.<tag>`, each part base64url. The version prefix
 * lets the scheme change without a guess; the IV is random per message (12 bytes,
 * the GCM norm); `aad` binds the ciphertext to the owner (the user id), so a row
 * copied onto another user's account fails authentication rather than decrypting.
 *
 * Any failure — wrong key, tampering, wrong aad, malformed payload — throws one
 * generic error. Nothing about the token or key is ever included in it.
 */
const VERSION = 'v1';

export function encryptToken(plain: string, key: Buffer, aad: string): string {
  if (key.length !== 32) throw new Error('encryption key must be 32 bytes');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, ...[iv, ct, tag].map((b) => b.toString('base64url'))].join('.');
}

export function decryptToken(payload: string, key: Buffer, aad: string): string {
  try {
    if (key.length !== 32) throw new Error('key');
    const [version, iv, ct, tag, extra] = payload.split('.');
    if (version !== VERSION || !iv || !ct || !tag || extra !== undefined) throw new Error('shape');
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
    decipher.setAAD(Buffer.from(aad));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(ct, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new Error('could not decrypt the stored token');
  }
}

/** A purpose-bound HMAC key derived from the encryption key, so one secret serves both jobs safely. */
export function deriveSigningKey(key: Buffer, purpose: string): Buffer {
  return createHmac('sha256', key).update(`noor-google:${purpose}`).digest();
}
