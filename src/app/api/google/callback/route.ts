import { type NextRequest } from 'next/server';

import { getSessionContext } from '@/lib/auth/session';
import { hasAtLeast } from '@/lib/auth/roles';
import { safeNext } from '@/lib/auth/redirect';
import { relativeRedirect } from '@/lib/http/redirect';
import { saveConnection } from '@/lib/google/connection';
import { readGoogleConfig } from '@/lib/google/config';
import { exchangeCode } from '@/lib/google/oauth';
import { deriveStateKey, OAUTH_COOKIE, verifyState } from '@/lib/google/state';

/**
 * Google redirects here after consent. Requires the same signed-in teacher who
 * started the flow, a valid unexpired `state` whose nonce matches the cookie, and
 * the PKCE verifier from that cookie. The cookie is cleared on every exit, so a
 * replayed callback has nothing to match. Provider text is never echoed.
 */
export async function GET(request: NextRequest) {
  const raw = request.cookies.get(OAUTH_COOKIE)?.value ?? '';
  const [nonce, verifier, encodedBack] = raw.split('.');
  let back = '/dashboard/settings';
  try {
    back = safeNext(Buffer.from(encodedBack ?? '', 'base64url').toString('utf8'), back);
  } catch {
    /* keep the default */
  }

  const finish = (flag: string) => {
    const res = relativeRedirect(`${back}${back.includes('?') ? '&' : '?'}google=${flag}`);
    res.cookies.set(OAUTH_COOKIE, '', { path: '/api/google', maxAge: 0 });
    return res;
  };

  const session = await getSessionContext();
  if (!session) return relativeRedirect('/login?next=/dashboard/settings');
  if (!hasAtLeast(session.role, 'scholar')) return finish('forbidden');

  const cfg = readGoogleConfig();
  if (!cfg) return finish('unavailable');

  const { searchParams } = request.nextUrl;
  if (searchParams.get('error')) {
    // Most often the teacher pressing Cancel; either way not worth logging text from Google.
    return finish('cancelled');
  }

  const code = searchParams.get('code');
  const state = searchParams.get('state');
  if (!code || !state || !verifier) return finish('failed');

  const check = verifyState(
    state,
    { userId: session.user.id, nonce },
    deriveStateKey(cfg.encryptionKey),
  );
  if (!check.ok) {
    console.warn('[google/callback] state rejected:', check.reason);
    return finish('failed');
  }

  const exchanged = await exchangeCode(cfg, { code, verifier });
  if (!exchanged.ok) {
    console.warn('[google/callback] exchange failed:', exchanged.reason);
    return finish(exchanged.reason === 'wrong_scope' ? 'scope' : 'failed');
  }

  if (!(await saveConnection(session.user.id, exchanged.refreshToken))) return finish('failed');
  return finish('connected');
}
