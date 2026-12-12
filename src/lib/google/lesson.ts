import 'server-only';

import { readGoogleConfig, type GoogleConfig } from './config';
import { connectionStore, type ConnectionStore } from './connection';
import { createMeetLink } from './meet';
import { refreshAccessToken } from './oauth';

export type MeetOutcome =
  | { ok: true; url: string }
  | { ok: false; reason: 'not_configured' | 'not_connected' | 'revoked' | 'failed' };

/**
 * Create a Meet link as the teacher. Never throws: every failure is a reason the
 * caller turns into the Jitsi fallback. Dependencies are injectable so the whole
 * path is testable with a mocked fetch and no database.
 */
export async function createMeetForTeacher(
  userId: string,
  service: string,
  deps: {
    config?: GoogleConfig | null;
    store?: ConnectionStore;
    fetchImpl?: typeof fetch;
    now?: Date;
  } = {},
): Promise<MeetOutcome> {
  const cfg = deps.config === undefined ? readGoogleConfig() : deps.config;
  if (!cfg) return { ok: false, reason: 'not_configured' };
  const store = deps.store ?? connectionStore;
  const fetchImpl = deps.fetchImpl ?? fetch;

  try {
    const refresh = await store.load(userId);
    if (!refresh) return { ok: false, reason: 'not_connected' };

    const access = await refreshAccessToken(cfg, refresh, fetchImpl);
    if (!access.ok) {
      if (access.reason === 'invalid_grant') {
        await store.markInvalid(userId);
        return { ok: false, reason: 'revoked' };
      }
      return { ok: false, reason: 'failed' };
    }

    const link = await createMeetLink(access.accessToken, { service, now: deps.now }, fetchImpl);
    return link.ok ? { ok: true, url: link.url } : { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}
