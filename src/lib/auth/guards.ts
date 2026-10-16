import 'server-only';

import { redirect } from 'next/navigation';

import { getSessionContext, type SessionContext } from './session';
import { hasAtLeast } from './roles';
import type { Role } from './redirect';

/**
 * Page-level guards.
 *
 * These are the **second** of three layers. `proxy.ts` is a convenience gate
 * that keeps users out of obviously wrong places; RLS is the boundary that
 * actually protects the data. These exist because proxy runs before routing and
 * can be bypassed by anything that reaches a route handler directly — and
 * because a page should never render a shell for data it cannot load.
 */

export async function requireUser(next?: string): Promise<SessionContext> {
  const ctx = await getSessionContext();
  if (!ctx) {
    redirect(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
  }
  return ctx;
}

export async function requireRole(required: Role, next?: string): Promise<SessionContext> {
  const ctx = await requireUser(next);
  if (!hasAtLeast(ctx.role, required)) {
    // A redirect, not a rewrite: this runs during render, past the proxy's
    // convenience gate, so there is no request left to rewrite. /403 is a dead
    // end on purpose — bouncing a signed-in user back to /login would loop,
    // because they are already authenticated and would return here.
    redirect('/403');
  }
  return ctx;
}

export async function requireStaff(next?: string): Promise<SessionContext> {
  return requireRole('moderator', next);
}

export async function requireAdmin(next?: string): Promise<SessionContext> {
  return requireRole('admin', next);
}
