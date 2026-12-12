import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';

import { readGoogleConfig } from './config';
import { decryptToken, encryptToken } from './crypto';
import { revokeToken } from './oauth';

/**
 * Storage for the teacher's Google connection. Service role only: the table has
 * no policy and no client grant (migration 0049), so these are the only readers
 * and writers of the encrypted token. Nothing here ever logs a token.
 */
export type ConnectionStore = {
  /** Decrypted refresh token for an active connection, else null. */
  load(userId: string): Promise<string | null>;
  markInvalid(userId: string): Promise<void>;
};

export async function saveConnection(userId: string, refreshToken: string): Promise<boolean> {
  const cfg = readGoogleConfig();
  if (!cfg) return false;
  const { error } = await createAdminClient()
    .from('google_connections')
    .upsert(
      {
        user_id: userId,
        refresh_token_enc: encryptToken(refreshToken, cfg.encryptionKey, userId),
        status: 'active',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    );
  return !error;
}

export const connectionStore: ConnectionStore = {
  async load(userId) {
    const cfg = readGoogleConfig();
    if (!cfg) return null;
    const { data } = await createAdminClient()
      .from('google_connections')
      .select('refresh_token_enc, status')
      .eq('user_id', userId)
      .maybeSingle();
    if (!data || data.status !== 'active') return null;
    try {
      return decryptToken(data.refresh_token_enc, cfg.encryptionKey, userId);
    } catch {
      // Key rotated or row damaged: treat as not connected so the teacher reconnects.
      await this.markInvalid(userId);
      return null;
    }
  },
  async markInvalid(userId) {
    await createAdminClient()
      .from('google_connections')
      .update({ status: 'invalid', updated_at: new Date().toISOString() })
      .eq('user_id', userId);
  },
};

/** Delete the stored token, then revoke it at Google (best effort). */
export async function disconnect(userId: string): Promise<void> {
  const token = await connectionStore.load(userId).catch(() => null);
  await createAdminClient().from('google_connections').delete().eq('user_id', userId);
  if (token) await revokeToken(token);
}
