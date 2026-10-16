import 'server-only';

import { cache } from 'react';
import type { User } from '@supabase/supabase-js';

import { createClient } from '@/lib/supabase/server';
import type { Role } from './redirect';
import { highestRole, lowerRole, readRoleClaim } from './roles';

export type SessionContext = {
  user: User;
  role: Role;
  onboarded: boolean;
};

// Re-exported so callers have one import for session concerns; the pure logic
// lives in ./roles so it can be unit-tested without a server environment.
export { hasAtLeast, readRoleClaim } from './roles';

/**
 * The current user, verified.
 *
 * `getUser()` validates the JWT with the auth server. `getSession()` only
 * decodes a cookie the client can write, so it is never used for anything
 * authorisation-relevant (docs/09 §2).
 *
 * Wrapped in React `cache()` so several guards in one render share a single
 * verification round trip.
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

/**
 * Identity, role and onboarding state.
 *
 * The role comes from the JWT claim but is reconciled against `user_roles`,
 * because a claim is only as fresh as the last token refresh — up to an hour
 * stale. For a *grant* that lag is harmless; for a *revocation* it is not, so
 * the lower of the two always wins.
 */
/**
 * The uncached read.
 *
 * `getSessionContext` below memoises per request, which is right for guards —
 * several of them in one render should share a single round trip. It is wrong
 * in exactly one place: an action that *creates* the session. `createAction`
 * resolves the context before every handler runs, including `auth: 'public'`
 * ones, so by the time `auth.verifyEmailOtp` has verified the code the cache
 * already holds the signed-out `null` from moments earlier. Reading it again
 * returns that null, the handler sees `role: 'seeker'` and `onboarded: false`,
 * and sends a freshly signed-in admin to the role chooser.
 *
 * Use this only where the session has just changed under you.
 */
export async function readSessionContext(): Promise<SessionContext | null> {
  const user = await getCurrentUser();
  if (!user) return null;

  const supabase = await createClient();
  const [{ data: roles }, { data: profile }] = await Promise.all([
    supabase.from('user_roles').select('role').eq('user_id', user.id),
    supabase.from('profiles').select('onboarded_at').eq('id', user.id).maybeSingle(),
  ]);

  const claimed = readRoleClaim(user);
  const actual = highestRole((roles ?? []).map((r) => r.role as Role));

  return {
    user,
    role: lowerRole(claimed, actual),
    onboarded: Boolean(profile?.onboarded_at),
  };
}

export const getSessionContext = cache(readSessionContext);

export type LandingContext = SessionContext & {
  /** A scholar whose profile has never left `draft` (or has no row yet). */
  scholarDraft: boolean;
};

/**
 * Everything `resolveDestination` needs, read fresh.
 *
 * Only the two sign-in exits call this — the OTP verify action and the OAuth
 * callback — so the extra `scholars` read is paid once per sign-in rather than
 * by every guard on every page, which is what adding it to
 * `readSessionContext` would have cost.
 */
export async function readLandingContext(): Promise<LandingContext | null> {
  const ctx = await readSessionContext();
  if (!ctx) return null;
  if (ctx.role !== 'scholar' || !ctx.onboarded) return { ...ctx, scholarDraft: false };

  const supabase = await createClient();
  const { data: scholar } = await supabase
    .from('scholars')
    .select('status')
    .eq('id', ctx.user.id)
    .maybeSingle();

  // No row yet is a draft too: they chose "scholar" and have not saved a step.
  return { ...ctx, scholarDraft: !scholar || scholar.status === 'draft' };
}
