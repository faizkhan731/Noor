import { NextResponse, type NextRequest } from 'next/server';

import { readRoleClaim } from '@/lib/auth/roles';
import { buildCsp } from '@/lib/security/csp';
import { updateSession } from '@/lib/supabase/proxy-session';

/**
 * Proxy — Next 16's rename of middleware, running on the Node runtime (ADR-001).
 *
 * This is a **convenience gate, not the security boundary.** The Next docs are
 * explicit that proxy should not be used as a session or authorization
 * solution, and we agree: it exists so a signed-out user gets a login page
 * instead of a broken dashboard shell. The real enforcement is `requireRole()`
 * on the page and RLS in the database — three independent layers (docs/09 §7).
 */

const PROTECTED_PREFIXES = ['/dashboard', '/onboarding', '/admin'] as const;
const STAFF_PREFIXES = ['/admin'] as const;

/**
 * Signed-in users have no business back on the login screen.
 *
 * `/join` is here too: it is the "which kind of account do you want" fork, and
 * the answer is already recorded for anyone who is signed in. Leaving it
 * reachable would offer a second account to someone who has one.
 */
const AUTH_ONLY_PREFIXES = ['/login', '/signup', '/verify-otp', '/join'] as const;

function startsWithAny(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Computed once per process, not per request.
 *
 * The policy has no nonce (ADR-002), so nothing in it varies by request — and
 * rebuilding the same string on every hit of every route would be pure waste on
 * the hottest code path in the app.
 */
const CSP = buildCsp({
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  isDev: process.env.NODE_ENV === 'development',
  // Only widen the policy for Turnstile where the widget can actually render.
  turnstile: Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY),
  // `upgrade-insecure-requests` only where there is a secure origin to upgrade to.
  // Production is always https (the boot check enforces it), so this is unchanged
  // there; it stops a locally-served production build breaking its own prefetches.
  secureOrigin: (process.env.NEXT_PUBLIC_SITE_URL ?? '').startsWith('https://'),
});

/**
 * Applied to redirects and rewrites too, not just the pass-through response.
 *
 * A redirect carries a body in some browsers, and more to the point the 403
 * rewrite renders a real page — leaving either without a policy would mean the
 * one response an attacker is most likely to be looking at is the unprotected
 * one.
 */
function withSecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set('Content-Security-Policy', CSP);
  return response;
}

/**
 * Carry the refreshed session cookies onto a response we built ourselves.
 *
 * `updateSession` writes any rotated tokens onto *its* pass-through response.
 * Every redirect and rewrite here is a new `NextResponse`, and returning one
 * without copying them drops the rotation — the browser keeps the old refresh
 * token, which GoTrue has already consumed, and the user is signed out on a
 * later request for no visible reason.
 */
function withSessionCookies(from: NextResponse, to: NextResponse): NextResponse {
  for (const cookie of from.cookies.getAll()) {
    to.cookies.set(cookie);
  }
  return to;
}

export async function proxy(request: NextRequest) {
  const { response, user } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  if (user && startsWithAny(pathname, AUTH_ONLY_PREFIXES)) {
    return withSecurityHeaders(
      withSessionCookies(response, NextResponse.redirect(new URL('/', request.url))),
    );
  }

  if (!startsWithAny(pathname, PROTECTED_PREFIXES)) {
    return withSecurityHeaders(response);
  }

  if (!user) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    url.searchParams.set('next', `${pathname}${search}`);
    return withSecurityHeaders(withSessionCookies(response, NextResponse.redirect(url)));
  }

  if (startsWithAny(pathname, STAFF_PREFIXES)) {
    const role = readRoleClaim(user);
    if (role !== 'admin' && role !== 'moderator') {
      // Rewrite, not redirect: the attempted URL stays in the address bar so the
      // user can see what they tried to open, and a signed-in user without the
      // role is not bounced around a loop they cannot escape.
      //
      // With an explicit 403. A bare rewrite answered 200, so to anything that
      // reads status rather than pixels — a monitor, a crawler, a test, an API
      // client following the URL — a refused `/admin` looked like a page that
      // worked.
      return withSecurityHeaders(
        withSessionCookies(
          response,
          NextResponse.rewrite(new URL('/403', request.url), { status: 403 }),
        ),
      );
    }
  }

  return withSecurityHeaders(response);
}

export const config = {
  matcher: [
    /*
     * Everything except static assets and image optimisation. Running the
     * session refresh on font and image requests would triple the auth-server
     * traffic for no benefit.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff2?)$).*)',
  ],
};
