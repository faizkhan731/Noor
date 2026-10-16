import { type NextRequest } from 'next/server';

import { optionalNext } from '@/lib/auth/redirect';
import { relativeRedirect } from '@/lib/http/redirect';

/**
 * `/signup` is the same door as `/login`.
 *
 * There is no separate registration form and there should not be: the only way
 * in is an email OTP (or Google), and requesting a code creates the account if
 * it does not exist. A second page rendering the same form would be two copies
 * of the most security-sensitive component in the app, free to drift apart —
 * and the one that drifted would be the one nobody was testing.
 *
 * But the URL has to work. It is the destination of the primary call to action
 * on `/become-a-scholar`, it is listed in `proxy.ts`'s `AUTH_ONLY_PREFIXES` and
 * in `NEVER_RETURN_TO`, and "sign up" is the link a marketing page, an email or
 * a partner site will reach for. It was simply never built, so the whole scholar
 * recruitment funnel ended on a 404 — invisible to typecheck, unit tests and the
 * build, and caught by `tests/e2e/02-scholar-onboarding.spec.ts` following the
 * call to action rather than merely asserting the link was present.
 *
 * A route handler rather than a page: this renders nothing, and under Cache
 * Components a page that reads `searchParams` only to redirect would need a
 * Suspense boundary around content that never exists.
 *
 * Note what is deliberately *not* done here — `next` is not defaulted to
 * `/onboarding/role`. Post-login routing already resolves `next` → incomplete
 * onboarding → role home (UF-5), so a new arrival reaches the role chooser on
 * its own, while someone who finished onboarding a year ago and clicked an old
 * "sign up" link is not dragged back through it. Forcing the destination here
 * would override a rule that already exists and is already right.
 */
export function GET(request: NextRequest) {
  const params = new URLSearchParams();

  // Carry a caller-supplied destination, but only through the same guard the
  // login page uses. `/signup?next=https://evil.example` must not become a
  // laundered open redirect just because it changed hands on the way.
  const next = optionalNext(request.nextUrl.searchParams.get('next') ?? undefined);
  if (next) params.set('next', next);

  // `?role=scholar` is intent, not authorisation — it decides nothing and grants
  // nothing. Preserved so the role chooser can offer the obvious default to
  // someone who arrived from the scholar funnel; ignored everywhere else.
  const role = request.nextUrl.searchParams.get('role');
  if (role === 'scholar' || role === 'seeker') params.set('role', role);

  /*
    A **relative** Location, not `NextResponse.redirect(new URL('/login', request.url))`.

    That is what this used to be, and `request.url` reports the server's own origin
    rather than the public one: a request to `http://127.0.0.1:3100/signup` answered
    `location: http://localhost:3100/login?role=scholar`, and kept saying `localhost`
    even when the request carried `Host: noor.example.com`. Because the policy
    carries `upgrade-insecure-requests`, the browser then upgraded that to
    `https://localhost:3100` and `connect-src 'self'` blocked it — so Next's prefetch
    of the primary call to action on `/join` and `/become-a-scholar` failed with
    "The action has been blocked" in the console, on the most important conversion
    path we have. See `lib/http/redirect.ts`.
  */
  const query = params.toString();
  return relativeRedirect(`/login${query ? `?${query}` : ''}`);
}
