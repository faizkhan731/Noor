'use server';

import { redirect } from 'next/navigation';

import { createAction } from '@/lib/actions/create-action';
import { fail, ok } from '@/lib/actions/errors';
import { optionalNext, resolveDestination, safeNext } from '@/lib/auth/redirect';
import { readLandingContext } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { BUCKETS, hashIdentifier, rateLimiter } from '@/lib/rate-limit';
import { siteConfig } from '@/config/site';
import { checkOtpIdentifierLimit, type OtpIdentity } from './otp-limits';
import { googleSignInSchema, requestOtpSchema, selectRoleSchema, verifyOtpSchema } from './schemas';

/** The channel half of a parsed OTP input — the identity the limit is keyed on. */
function identityOf(
  input: { channel: 'email'; email: string } | { channel: 'phone'; phone: string },
): OtpIdentity {
  return input.channel === 'phone'
    ? { channel: 'phone', phone: input.phone }
    : { channel: 'email', email: input.email };
}

/**
 * Send a 6-digit email OTP.
 *
 * A code, not a magic link: magic links break inside the Gmail, Instagram and
 * Facebook in-app browsers, which is where a large share of this audience opens
 * email (docs/05 D8).
 *
 * The response is identical whether or not the account exists — same shape,
 * same message, no early return on "unknown email". Anything else turns the
 * login form into an account-enumeration oracle.
 */
export const requestEmailOtp = createAction(
  {
    name: 'auth.requestEmailOtp',
    schema: requestOtpSchema,
    auth: 'public',
    // Email bucket by default; the phone branch consumes the tighter SMS bucket
    // explicitly below, because an SMS costs money and email does not.
    rateLimit: 'otpRequest',
    rateLimitBy: 'ip',
    turnstile: true,
  },
  async (ctx, input) => {
    // Per-account limit, on top of the per-IP one the wrapper applied. Without
    // it, one victim's inbox (or SMS bill) could be flooded from a pool of IPs.
    // The message is the same whether or not the account exists.
    const perIdentifier = await checkOtpIdentifierLimit('request', identityOf(input));
    if (!perIdentifier.allowed) {
      return fail(
        'RATE_LIMITED',
        `Too many codes requested for this ${input.channel === 'phone' ? 'number' : 'address'}. Please try again in about ${perIdentifier.retryInMinutes} minute${perIdentifier.retryInMinutes === 1 ? '' : 's'}.`,
      );
    }

    const supabase = await createClient();

    // A second, tighter limit for the SMS channel, applied here rather than in
    // the wrapper because `createAction`'s spec is static and cannot know which
    // channel the request turned out to be. Email already consumed the shared
    // `otpRequest` bucket above; this adds the SMS-specific one on top, so an
    // abused phone endpoint cannot spend a real provider's money at email rates.
    if (input.channel === 'phone') {
      const spec = BUCKETS.otpRequestSms;
      const verdict = await rateLimiter.check(
        spec.bucket,
        hashIdentifier(ctx.ip ?? 'unknown'),
        spec.limit,
        spec.windowSec,
      );

      if (!verdict.allowed) {
        return fail(
          'RATE_LIMITED',
          'Too many code requests. Please wait a little before trying again.',
        );
      }
    }

    // Both channels create the account on first use — there is no separate
    // registration step. `signInWithOtp` takes one identifier or the other, and
    // the schema has already guaranteed exactly one is present.
    const { error } =
      input.channel === 'phone'
        ? await supabase.auth.signInWithOtp({
            phone: input.phone,
            options: { shouldCreateUser: true },
          })
        : await supabase.auth.signInWithOtp({
            email: input.email,
            options: { shouldCreateUser: true },
          });

    if (error) {
      // Logged for us, never differentiated for the caller: whether the number
      // or address already exists is not something an unauthenticated stranger
      // gets to learn by watching responses.
      console.error('[auth.requestOtp]', input.channel, error.message);
    }

    return ok(
      input.channel === 'phone'
        ? { channel: 'phone' as const, sentTo: input.phone }
        : { channel: 'email' as const, sentTo: input.email },
    );
  },
);

/**
 * Exchange the code for a session.
 *
 * Failure is deliberately generic — "that code didn't work" — rather than
 * distinguishing expired from wrong from never-issued, each of which leaks
 * something to someone guessing.
 */
export const verifyEmailOtp = createAction(
  {
    name: 'auth.verifyEmailOtp',
    schema: verifyOtpSchema,
    auth: 'public',
    rateLimit: 'otpVerify',
    rateLimitBy: 'ip',
  },
  async (_ctx, input) => {
    // docs/09 §9: five attempts per 15 minutes per *account*. The wrapper's
    // per-IP limit alone let a guesser rotate addresses and keep five fresh
    // guesses each time against the same code. Checked before the code is, so
    // a locked account learns nothing from further guesses.
    const perIdentifier = await checkOtpIdentifierLimit('verify', identityOf(input));
    if (!perIdentifier.allowed) {
      return fail(
        'RATE_LIMITED',
        `Too many attempts. Please try again in about ${perIdentifier.retryInMinutes} minute${perIdentifier.retryInMinutes === 1 ? '' : 's'}, or request a new code then.`,
      );
    }

    const supabase = await createClient();

    // `type` must match the channel: 'sms' for a phone code, 'email' for an
    // emailed one. Passing the wrong pair fails as "invalid token", which reads
    // like a mistyped code and is very hard to tell apart from one.
    const { data, error } =
      input.channel === 'phone'
        ? await supabase.auth.verifyOtp({
            phone: input.phone,
            token: input.token,
            type: 'sms',
          })
        : await supabase.auth.verifyOtp({
            email: input.email,
            token: input.token,
            type: 'email',
          });

    if (error || !data.user) {
      return fail('VALIDATION', 'That code didn’t work. Check it and try again.', {
        token: ['Incorrect or expired code.'],
      });
    }

    // Uncached on purpose: `createAction` already resolved the session for this
    // request, before this handler verified the code, so the memoised value is
    // the signed-out `null`. Reading through the cache here sent every newly
    // signed-in user to the role chooser. See `readSessionContext`.
    const landing = await readLandingContext();

    return ok({
      redirectTo: resolveDestination({
        next: input.next,
        role: landing?.role ?? 'seeker',
        onboarded: landing?.onboarded ?? false,
        scholarDraft: landing?.scholarDraft ?? false,
      }),
    });
  },
);

/**
 * Begin Google OAuth (PKCE).
 *
 * `next` is validated here *and* again in the callback. It travels through
 * Google and comes back attacker-influenceable, so trusting the outbound
 * validation on the return leg would defeat the point.
 */
export const signInWithGoogle = createAction(
  {
    name: 'auth.signInWithGoogle',
    schema: googleSignInSchema,
    auth: 'public',
    rateLimit: 'oauthStart',
    rateLimitBy: 'ip',
  },
  async (_ctx, input) => {
    const supabase = await createClient();
    // `optionalNext`, not `safeNext(…, '/')`: an absent `next` must stay absent.
    // Defaulting it to '/' made the callback honour '/' as an explicit intent,
    // so every Google sign-in skipped the role chooser and landed on the home
    // page — the same defect `optionalNext` was written to end on the OTP path.
    const next = optionalNext(input.next);
    const callback = next
      ? `${siteConfig.url}/auth/callback?next=${encodeURIComponent(next)}`
      : `${siteConfig.url}/auth/callback`;

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: callback,
        queryParams: { access_type: 'offline', prompt: 'consent' },
      },
    });

    if (error || !data.url) {
      return fail('INTERNAL', 'Could not start Google sign-in. Please try again.');
    }

    return ok({ url: data.url });
  },
);

/**
 * Choose seeker or scholar.
 *
 * The schema admits only those two values, so staff roles cannot be requested.
 * The grant is written with the admin client because `user_roles` is admin-only
 * under RLS — a client-side insert is correctly rejected.
 */
export const selectRole = createAction(
  {
    name: 'auth.selectRole',
    schema: selectRoleSchema,
    auth: 'authenticated',
    rateLimit: 'roleSelect',
    audit: true,
  },
  async (ctx, input) => {
    const db = createAdminClient();

    if (input.role === 'scholar') {
      const { error } = await db
        .from('user_roles')
        .insert({ user_id: ctx.userId!, role: 'scholar' });
      // 23505 = already has the role, which is success from the user's view.
      if (error && error.code !== '23505') {
        console.error('[auth.selectRole]', error.message);
        return fail('INTERNAL', 'Could not save your choice. Please try again.');
      }
    }

    const { error: profileError } = await db
      .from('profiles')
      .update({ onboarded_at: new Date().toISOString() })
      .eq('id', ctx.userId!);

    if (profileError) {
      console.error('[auth.selectRole] profile', profileError.message);
      return fail('INTERNAL', 'Could not save your choice. Please try again.');
    }

    return ok({
      // A seeker used to be dropped straight on `/scholars`, which meant we
      // never learned their city, never learned what they were looking for, and
      // could not show them a single relevant teacher. Both roles now get a
      // first step; the seeker's is one short screen.
      redirectTo: safeNext(
        input.next,
        input.role === 'scholar' ? '/onboarding/scholar/identity' : '/onboarding/seeker',
      ),
      // A new role only enters the JWT at the next token refresh; the client
      // refreshes the session before navigating so guards see it immediately.
      needsSessionRefresh: input.role === 'scholar',
    });
  },
);

/**
 * Sign out of *this* device.
 *
 * `scope: 'local'` rather than the GoTrue default of `'global'`, and the default is
 * genuinely the wrong behaviour here: signing out on a laptop would also revoke the
 * refresh token on the phone in your pocket. For this audience — a scholar whose
 * only device is a phone, a committee secretary who uses both — being silently
 * logged out everywhere because you tidied up one browser tab is a surprise with no
 * upside. Revoking every session is a *different* action with a different intent,
 * and it has one home: `moderation.setSuspension`. That used to say it called
 * `auth.admin.signOut(userId, 'global')` — it did, and the call was inert.
 * `GoTrueAdminApi.signOut(jwt, scope)` takes an *access token*, not a user id, so a
 * uuid earns a 403 `bad_jwt` and every session survived. The revocation now happens
 * inside `suspend_user()` (migration 0036), which deletes the GoTrue session rows in
 * the same transaction as the suspension. "Sign out of other devices" is D8, still
 * unbuilt; when it is built, `scope: 'others'` on the *user's own* client is the
 * mechanism, because that call does have a real JWT to send.
 *
 * This also had a second, quieter cost. `tests/e2e/05-auth-and-access.spec.ts`
 * signs out using the seeker fixture, so a global revoke destroyed
 * `tests/e2e/.auth/seeker.json` for the *rest of the run* — every later spec
 * needing that session was silently signed out. Nothing noticed for as long as no
 * spec after `05` used it; the moment one did (`07`), two tests failed in the full
 * suite and passed in isolation, which is the least debuggable shape a test failure
 * has.
 */
export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: 'local' });
  redirect('/');
}
