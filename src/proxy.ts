import { NextResponse, type NextRequest } from 'next/server';

import type { SupabaseClient } from '@supabase/supabase-js';

import { detailProbeFor, isRoleRefused, type DetailProbe } from '@/lib/auth/route-access';
import { readRoleClaim } from '@/lib/auth/roles';
import { buildCsp } from '@/lib/security/csp';
import { updateSession } from '@/lib/supabase/proxy-session';
import type { Database } from '@/types/database';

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

/**
 * Rewrite targets for a refusal. The URL in the address bar stays the one the
 * user asked for; the body and the **status** come from the target (ADR-010):
 *
 *   - `/403` calls `forbidden()` and is prerendered as a 403 — `forbidden.tsx`.
 *   - `/_not-found` is Next's own not-found route, prerendered as a 404 —
 *     `not-found.tsx`.
 *
 * A rewrite's own `status` is not honoured by Next's router (it is dropped in
 * `resolve-routes`), which is why `rewrite(…, { status: 403 })` used to answer
 * 200: the status has to be a property of the page rewritten *to*.
 */
const FORBIDDEN_PATH = '/403';
const NOT_FOUND_PATH = '/_not-found';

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

/**
 * Signed-in surfaces are never indexable, and saying so in a header covers the
 * one case the pages' own `robots` metadata cannot reach cleanly: a `notFound()`
 * or `forbidden()` that fires after the shell has streamed, which can only ever
 * answer 200 (ADR-010).
 */
function withNoIndex(response: NextResponse): NextResponse {
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}

/** A rewrite to a refusal page, with everything a proxy response must carry. */
function refuse(request: NextRequest, session: NextResponse, target: string): NextResponse {
  return withSecurityHeaders(
    withNoIndex(withSessionCookies(session, NextResponse.rewrite(new URL(target, request.url)))),
  );
}

/**
 * Speculative fetches the router makes ahead of a click. They are for the static
 * shell, they arrive in bursts (a list of twenty enquiries prefetches twenty
 * detail pages), and a wrong answer costs nothing — the real navigation is
 * checked. So they never pay for a record lookup.
 */
function isPrefetch(request: NextRequest): boolean {
  return (
    request.headers.has('next-router-prefetch') ||
    request.headers.has('next-router-segment-prefetch')
  );
}

/**
 * A page load — a document or an RSC navigation — as opposed to a server-action
 * POST to the same URL. Only page loads are refused here. An action posted from a
 * tab opened before the record went away (a request taken down, an enquiry
 * withdrawn) must reach `createAction()`, which runs its own auth and role checks
 * and returns the product's refusal ("no longer open"); rewriting the POST to a
 * refusal page instead makes Next answer "Server Action not found" and the user
 * lands on the error boundary. The boundary for actions is the action layer plus
 * RLS, never this file (docs/09 §7).
 */
function isPageLoad(request: NextRequest): boolean {
  return request.method === 'GET' || request.method === 'HEAD';
}

/**
 * Can the caller see the record this URL names? The same read under the same
 * RLS as the page, so the answer is the page's answer, one step earlier.
 *
 * `true` on any error: this is the convenience layer (docs/09 §7), and when it
 * cannot tell, the page decides — it renders its own not-found state, with the
 * status the stream allows. Failing *closed* here would turn a database blip
 * into a 404 on records that exist.
 */
async function recordVisible(
  supabase: SupabaseClient<Database>,
  probe: Exclude<DetailProbe, { kind: 'missing' }>,
): Promise<boolean> {
  try {
    if (probe.kind === 'request_detail') {
      const { data, error } = await supabase.rpc('request_detail', { p_id: probe.id });
      if (error) return true;
      // A composite-returning function yields a row of nulls, not no row.
      return Boolean((data as { id?: string | null } | null)?.id);
    }
    const { data, error } = await supabase
      .from(probe.table)
      .select('id')
      .eq('id', probe.id)
      .maybeSingle();
    if (error) return true;
    return data !== null;
  } catch {
    return true;
  }
}

export async function proxy(request: NextRequest) {
  const { response, user, supabase } = await updateSession(request);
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
    return withSecurityHeaders(
      withNoIndex(withSessionCookies(response, NextResponse.redirect(url))),
    );
  }

  // Signed in, wrong role: /admin for non-staff, the scholar-only dashboard for
  // a seeker. Rewrite, not redirect — the attempted URL stays in the address bar
  // so the user can see what they tried to open, and a signed-in user without
  // the role is not bounced around a loop they cannot escape. The 403 *status*
  // comes from the rewrite target (see FORBIDDEN_PATH); before ADR-010 this
  // answered 200, so to anything that reads status rather than pixels — a
  // monitor, a crawler, a test, an API client — a refused page looked like one
  // that worked.
  //
  // The claim alone, not reconciled against `user_roles` as the page guard does:
  // the guard takes the *lower* of the two, so anything refused here is refused
  // there too, and a demotion the claim has not caught up with is still caught
  // by the guard (`requireRole()` → a client hop to /403, which answers 403).
  if (isPageLoad(request) && isRoleRefused(pathname, readRoleClaim(user))) {
    return refuse(request, response, FORBIDDEN_PATH);
  }

  // A detail page whose record this caller cannot see — someone else's request,
  // an id that never existed. The page would say so too, but only after the
  // shell had streamed with a 200; asking first is the only way to answer 404
  // (Next's streaming guide, "The HTTP contract"). One indexed lookup, on detail
  // routes only, never on prefetches.
  if (isPageLoad(request) && !isPrefetch(request)) {
    const probe = detailProbeFor(pathname, request.nextUrl.searchParams);
    if (probe && (probe.kind === 'missing' || !(await recordVisible(supabase, probe)))) {
      return refuse(request, response, NOT_FOUND_PATH);
    }
  }

  return withSecurityHeaders(withNoIndex(response));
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
