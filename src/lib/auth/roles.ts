import type { User } from '@supabase/supabase-js';

import type { Role } from './redirect';

/**
 * Pure role logic — no I/O, no `server-only`.
 *
 * Deliberately separate from `session.ts`: these are the predicates that decide
 * who can do what, so they must be unit-testable in isolation. Burying them in
 * a module that also opens database connections makes the most
 * security-relevant code in the app the hardest to test.
 */

export const ROLE_RANK: Record<Role, number> = {
  seeker: 1,
  scholar: 2,
  moderator: 3,
  admin: 4,
};

/**
 * Reads the `user_role` claim stamped by the access-token hook (migration 0002).
 *
 * Reads **`app_metadata` only**. `user_metadata` is writable by the user through
 * the auth API, so a role read from there would be self-assignable — this is the
 * single most important line in the file, and there is a test for it.
 *
 * Anything unrecognised degrades to `seeker`, the least privilege.
 */
export function readRoleClaim(user: User | null): Role {
  if (!user) return 'seeker';
  const claim = (user.app_metadata as Record<string, unknown> | undefined)?.user_role;
  return typeof claim === 'string' && claim in ROLE_RANK ? (claim as Role) : 'seeker';
}

export function hasAtLeast(role: Role, required: Role): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[required];
}

/** The highest of a set of roles, defaulting to the least privilege. */
export function highestRole(roles: readonly Role[]): Role {
  return roles.reduce<Role>((top, r) => (ROLE_RANK[r] > ROLE_RANK[top] ? r : top), 'seeker');
}

/** The lower of two roles — used so a stale JWT cannot out-rank a demotion. */
export function lowerRole(a: Role, b: Role): Role {
  return ROLE_RANK[a] <= ROLE_RANK[b] ? a : b;
}
