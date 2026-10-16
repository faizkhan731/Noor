import { type NextRequest } from 'next/server';

import { optionalNext, resolveDestination } from '@/lib/auth/redirect';
import { readLandingContext } from '@/lib/auth/session';
import { relativeRedirect } from '@/lib/http/redirect';
import { createClient } from '@/lib/supabase/server';

/**
 * OAuth callback (PKCE).
 *
 * The code exchange happens here, on the server, so the verifier never touches
 * client JavaScript.
 *
 * `next` is re-validated on this leg even though it was validated before the
 * redirect out. It has since made a round trip through a third party and
 * arrives as attacker-influenceable input — treating it as trusted because
 * "we checked it earlier" is precisely how open redirects survive review.
 */
/*
  Every exit from this handler is a **relative** redirect.

  It used to build each one against `request.nextUrl.origin`, which is the server's
  own origin rather than the public one — measurably so, and unchanged by the `Host`
  header. Two consequences: a successful sign-in could land the user on a host that
  is not the site they started on, and a redirect that is *able* to change origin is
  the open-redirect shape this handler already re-validates `next` to avoid. A
  relative Location cannot leave the origin at all, so that guarantee becomes
  structural instead of resting on the validator alone. See `lib/http/redirect.ts`.
*/
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  // `optionalNext`, never `safeNext(…, '/')`: a defaulted '/' is honoured by
  // `resolveDestination` as explicit intent, which sent every Google sign-in to
  // the home page — past the role chooser, the wizard and /admin alike.
  const next = optionalNext(searchParams.get('next'));

  // The provider reports refusals here; surface them without echoing provider
  // text into our UI.
  const providerError = searchParams.get('error');
  if (providerError) {
    console.error('[auth/callback] provider error:', providerError);
    return relativeRedirect('/login?error=oauth');
  }

  if (!code) {
    return relativeRedirect('/login?error=missing_code');
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    console.error('[auth/callback] exchange failed:', error.message);
    return relativeRedirect('/login?error=exchange');
  }

  const landing = await readLandingContext();
  const destination = resolveDestination({
    next,
    role: landing?.role ?? 'seeker',
    onboarded: landing?.onboarded ?? false,
    scholarDraft: landing?.scholarDraft ?? false,
  });

  return relativeRedirect(destination);
}
