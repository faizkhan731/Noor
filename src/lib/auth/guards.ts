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
    // Normally unreachable: the proxy refuses this request first, with a real
    // HTTP 403, from the same role table (`lib/auth/route-access.ts`, ADR-010).
    // Reaching this line means the proxy and the database disagree — a demotion
    // the JWT claim has not caught up with — and the shell has already streamed,
    // so no status can be set here.
    //
    // A redirect to /403, not `forbidden()`. Mid-stream, `forbidden()` renders
    // `app/forbidden.tsx` *inside* the current layout, and that file must carry
    // its own header and `<main>` for the pre-stream case — measured, it doubled
    // up with `DashboardShell`'s. The redirect becomes a client-side hop to /403,
    // whose prerender answers 403, so the refusal still ends on an honest status.
    // Not /login: that would loop, because the user is already signed in.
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
