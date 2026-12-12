import 'server-only';

import { GOOGLE_SCOPE, type GoogleConfig } from './config';
import { pkceChallenge } from './state';

/** Every outbound call has a deadline: a slow Google must not hold a teacher's click open. */
export const GOOGLE_TIMEOUT_MS = 8000;

type FetchLike = typeof fetch;

export function buildAuthUrl(cfg: GoogleConfig, p: { state: string; verifier: string }): string {
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.searchParams.set('client_id', cfg.clientId);
  u.searchParams.set('redirect_uri', cfg.redirectUri);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', GOOGLE_SCOPE);
  u.searchParams.set('access_type', 'offline');
  u.searchParams.set('prompt', 'consent');
  u.searchParams.set('include_granted_scopes', 'false');
  u.searchParams.set('state', p.state);
  u.searchParams.set('code_challenge', pkceChallenge(p.verifier));
  u.searchParams.set('code_challenge_method', 'S256');
  return u.toString();
}

async function postForm(url: string, body: Record<string, string>, fetchImpl: FetchLike) {
  return fetchImpl(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body).toString(),
    signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS),
    cache: 'no-store',
  });
}

export type CodeExchange =
  | { ok: true; refreshToken: string; scope: string }
  | { ok: false; reason: 'no_refresh_token' | 'wrong_scope' | 'failed' };

export async function exchangeCode(
  cfg: GoogleConfig,
  p: { code: string; verifier: string },
  fetchImpl: FetchLike = fetch,
): Promise<CodeExchange> {
  try {
    const res = await postForm(
      'https://oauth2.googleapis.com/token',
      {
        code: p.code,
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: cfg.redirectUri,
        grant_type: 'authorization_code',
        code_verifier: p.verifier,
      },
      fetchImpl,
    );
    if (!res.ok) return { ok: false, reason: 'failed' };
    const json = (await res.json()) as { refresh_token?: string; scope?: string };
    const scope = json.scope ?? '';
    // The user can untick the permission on the consent screen.
    if (!scope.split(' ').includes(GOOGLE_SCOPE)) return { ok: false, reason: 'wrong_scope' };
    if (!json.refresh_token) return { ok: false, reason: 'no_refresh_token' };
    return { ok: true, refreshToken: json.refresh_token, scope };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

export type AccessToken =
  { ok: true; accessToken: string } | { ok: false; reason: 'invalid_grant' | 'failed' };

export async function refreshAccessToken(
  cfg: GoogleConfig,
  refreshToken: string,
  fetchImpl: FetchLike = fetch,
): Promise<AccessToken> {
  try {
    const res = await postForm(
      'https://oauth2.googleapis.com/token',
      {
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      },
      fetchImpl,
    );
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, reason: body.error === 'invalid_grant' ? 'invalid_grant' : 'failed' };
    }
    const json = (await res.json()) as { access_token?: string };
    return json.access_token
      ? { ok: true, accessToken: json.access_token }
      : { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

/** Best effort: the stored token is deleted regardless of what Google answers. */
export async function revokeToken(token: string, fetchImpl: FetchLike = fetch): Promise<boolean> {
  try {
    const res = await postForm('https://oauth2.googleapis.com/revoke', { token }, fetchImpl);
    return res.ok;
  } catch {
    return false;
  }
}
