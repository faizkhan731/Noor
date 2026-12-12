import 'server-only';

import { siteConfig } from '@/config/site';

/**
 * Google Meet configuration (ADR-015). Everything here is optional: with any of
 * the three variables missing or malformed the feature is off and lessons use
 * the Jitsi room. Server-only — none of these may ever be NEXT_PUBLIC_.
 */
export type GoogleConfig = {
  clientId: string;
  clientSecret: string;
  /** 32 bytes. */
  encryptionKey: Buffer;
  redirectUri: string;
};

export const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

export function readGoogleConfig(
  env: Record<string, string | undefined> = process.env,
  siteUrl: string = env.NEXT_PUBLIC_SITE_URL || siteConfig.url,
): GoogleConfig | null {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  const rawKey = env.GOOGLE_TOKEN_ENCRYPTION_KEY?.trim();
  if (!clientId || !clientSecret || !rawKey) return null;

  const encryptionKey = Buffer.from(rawKey, 'base64');
  if (encryptionKey.length !== 32) return null;

  return {
    clientId,
    clientSecret,
    encryptionKey,
    redirectUri: `${siteUrl.replace(/\/+$/, '')}/api/google/callback`,
  };
}

export const googleConfigured = (): boolean => readGoogleConfig() !== null;
