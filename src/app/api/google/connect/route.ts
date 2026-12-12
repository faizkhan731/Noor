import { NextResponse, type NextRequest } from 'next/server';

import { getSessionContext } from '@/lib/auth/session';
import { hasAtLeast } from '@/lib/auth/roles';
import { safeNext } from '@/lib/auth/redirect';
import { relativeRedirect } from '@/lib/http/redirect';
import { readGoogleConfig } from '@/lib/google/config';
import { buildAuthUrl } from '@/lib/google/oauth';
import {
  newNonce,
  newPkceVerifier,
  signState,
  deriveStateKey,
  OAUTH_COOKIE,
} from '@/lib/google/state';
import { BUCKETS, hashIdentifier, rateLimiter } from '@/lib/rate-limit';

/**
 * Start "Connect Google Meet" (ADR-015). A plain GET link, not a form: a form post
 * that redirects off-site would be refused by the CSP's `form-action 'self'`.
 *
 * The user comes from `getUser()` (verified), the role must be scholar, and the
 * flow is authorization-code + PKCE with a signed `state` bound to this user and to
 * a nonce kept in an httpOnly cookie. The scope is `calendar.events` only.
 */
export async function GET(request: NextRequest) {
  const back = safeNext(request.nextUrl.searchParams.get('next'), '/dashboard/settings');
  const to = (flag: string) =>
    relativeRedirect(`${back}${back.includes('?') ? '&' : '?'}google=${flag}`);

  const session = await getSessionContext();
  if (!session) return relativeRedirect(`/login?next=${encodeURIComponent(back)}`);
  if (!hasAtLeast(session.role, 'scholar')) return to('forbidden');

  const cfg = readGoogleConfig();
  if (!cfg) return to('unavailable');

  const spec = BUCKETS.oauthStart;
  const limited = await rateLimiter.check(
    spec.bucket,
    `google:${hashIdentifier(session.user.id)}`,
    spec.limit,
    spec.windowSec,
  );
  if (!limited.allowed) return to('busy');

  const nonce = newNonce();
  const verifier = newPkceVerifier();
  const state = signState({ userId: session.user.id, nonce }, deriveStateKey(cfg.encryptionKey));

  const res = NextResponse.redirect(buildAuthUrl(cfg, { state, verifier }));
  res.cookies.set(OAUTH_COOKIE, `${nonce}.${verifier}.${Buffer.from(back).toString('base64url')}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cfg.redirectUri.startsWith('https://'),
    path: '/api/google',
    maxAge: 10 * 60,
  });
  return res;
}
