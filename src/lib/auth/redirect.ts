/**
 * Open-redirect guard.
 *
 * Pure and dependency-free so it can be unit-tested exhaustively — this is the
 * function standing between us and `/login?next=https://evil.example/phish`,
 * and the attacks against it are all string-shaped.
 */

/** Paths a signed-in user should never be sent "back" to. */
const NEVER_RETURN_TO = ['/login', '/signup', '/verify-otp', '/auth/callback', '/auth/confirm'];

/**
 * True only for a same-origin, absolute path.
 *
 * Rejected, with the reason each one matters:
 *   - `https://evil.com`   absolute URL to another origin
 *   - `//evil.com`         protocol-relative; browsers treat it as cross-origin
 *   - `/\evil.com`         backslash; some parsers normalise `\` to `/`
 *   - `\/evil.com`         same trick, reversed
 *   - `javascript:…`       scheme injection into a location assignment
 *   - `/login`             a redirect loop back into the auth flow
 *   - anything not starting with `/`
 */
export function isInternalPath(path: string | null | undefined): path is string {
  if (!path) return false;
  if (path.length > 512) return false;

  // Control characters (CR/LF especially) can split a Location header.
  // Written as explicit \u escapes rather than literal bytes: the literal
  // form is invisible in a diff and a formatter can silently mangle it.
  if (/[\u0000-\u001f\u007f]/.test(path)) return false;

  if (!path.startsWith('/')) return false;
  if (path.startsWith('//')) return false;
  if (path.startsWith('/\\') || path.startsWith('\\')) return false;
  if (path.includes('\\')) return false;

  // Reject anything that parses as having its own origin.
  try {
    const url = new URL(path, 'http://noor.internal');
    if (url.origin !== 'http://noor.internal') return false;
    if (NEVER_RETURN_TO.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`))) {
      return false;
    }
  } catch {
    return false;
  }

  return true;
}

/** `next` if it is safe, otherwise the fallback. Never throws. */
export function safeNext(next: string | null | undefined, fallback = '/'): string {
  return isInternalPath(next) ? next : fallback;
}

/**
 * `next` if it is safe, otherwise **undefined**.
 *
 * Distinct from `safeNext` because "no destination" and "the home page" are not
 * the same thing, and conflating them is a bug we shipped: passing `undefined`
 * as the fallback to `safeNext` triggers its `= '/'` default parameter, so an
 * absent `next` silently became `'/'`. `resolveDestination` then honoured it as
 * an explicit intent and skipped the role chooser — every brand-new user landed
 * on the home page instead of onboarding.
 */
export function optionalNext(next: string | null | undefined): string | undefined {
  return isInternalPath(next) ? next : undefined;
}

export type Role = 'seeker' | 'scholar' | 'moderator' | 'admin';

/**
 * Where a user lands after signing in. One implementation, used by the callback
 * route and the OTP verify action alike, so the two cannot disagree.
 *
 * Order matters: honouring `next` first is what preserves a seeker's typed
 * enquiry across the auth detour (docs/09 §6) — the single highest-value
 * conversion behaviour in the funnel.
 */
/**
 * Where a role belongs when there is nowhere more specific to go.
 *
 * Extracted so `resolveDestination` and the header's account menu cannot drift
 * into disagreeing about it — a "Dashboard" link that lands somewhere the user
 * is then refused is worse than no link.
 */
export function roleHome(role: Role): string {
  if (role === 'admin' || role === 'moderator') return '/admin';
  if (role === 'scholar') return '/dashboard';
  return '/dashboard/requests';
}

/**
 * The wizard's resume point. A route handler, not a step: which step is first
 * incomplete needs the whole draft (`features/onboarding`), which this pure
 * module cannot and should not load. `/onboarding/scholar` reads it and
 * redirects on.
 */
export const SCHOLAR_WIZARD_RESUME = '/onboarding/scholar';

/**
 * The header's account link: where the signed-in user's "home" button goes.
 *
 * Staff are exempt from the onboarding check for the same reason as in
 * `resolveDestination` below — their `onboarded_at` is routinely null, and the
 * role chooser is a dead end for them. The header used to skip that exemption,
 * so every admin was offered "Finish setting up" and sent to "I want to teach /
 * I want to learn", with no link back to `/admin`.
 */
export function accountLink(role: Role, onboarded: boolean): { label: string; href: string } {
  if (role === 'admin' || role === 'moderator') return { label: 'Admin', href: roleHome(role) };
  if (!onboarded) return { label: 'Finish setting up', href: '/onboarding/role' };
  return { label: 'Dashboard', href: roleHome(role) };
}

/**
 * Where a user lands after signing in (docs/09 §6), in this order:
 *
 *   1. a safe `next` — intent preservation, the funnel's highest-value rule;
 *   2. staff → `/admin`, **before** the onboarding check. Staff accounts are
 *      granted by an admin, not chosen on the role chooser, so `onboarded_at`
 *      is routinely null for them (every seeded moderator and admin) — and the
 *      chooser is a dead end for someone whose role is not seeker or scholar;
 *   3. not onboarded → the role chooser;
 *   4. a scholar whose profile is still a draft → their next incomplete wizard
 *      step, via `SCHOLAR_WIZARD_RESUME`;
 *   5. the role's home.
 */
export function resolveDestination(input: {
  next?: string | null;
  role: Role;
  onboarded: boolean;
  /** True when the user is a scholar whose profile has never left `draft`. */
  scholarDraft?: boolean;
}): string {
  if (isInternalPath(input.next)) return input.next;
  if (input.role === 'admin' || input.role === 'moderator') return roleHome(input.role);
  if (!input.onboarded) return '/onboarding/role';
  if (input.role === 'scholar' && input.scholarDraft) return SCHOLAR_WIZARD_RESUME;
  // A seeker's post-login home is the marketing home page, not their enquiries —
  // they signed in to carry on browsing. `roleHome` is about where the *account
  // menu* points, which for a seeker is their enquiries. The two differ on
  // purpose.
  if (input.role === 'seeker') return '/';
  return roleHome(input.role);
}
