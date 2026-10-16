import type { Role } from './redirect';
import { hasAtLeast } from './roles';

/**
 * Which routes need which role, and which routes name a record — decided before
 * rendering, so the response can still carry an honest status (ADR-010).
 *
 * Pure and dependency-free so it is unit-testable; `proxy.ts` does the I/O.
 *
 * ## Why this has to happen in the proxy
 *
 * Every signed-in route renders inside `DashboardShell`, whose header and
 * sidebar are `<Suspense>` boundaries over per-user data, and under Cache
 * Components a page's own session read must sit inside one too. So by the time
 * a page's `requireRole()` or `notFound()` runs, the shell has been flushed and
 * the status is committed as 200 — Next's docs say so outright (streaming guide,
 * "The HTTP contract"). The page can still *show* the right thing; only something
 * that runs before rendering can *answer* with 403 or 404. That is the proxy.
 *
 * This is still the convenience layer, not the boundary (docs/09 §7): the page
 * guards and RLS enforce independently and do not read this table. It must only
 * ever be *stricter-or-equal in what it lets through* than they are — a gate here
 * that refused something the page would allow would be a bug, not a defence.
 */

type RoleGate = {
  prefix: string;
  role: Role;
  /**
   * `false` gates only the paths *below* the prefix. `/onboarding/scholar` itself
   * is a route handler that sends a non-scholar to the role chooser — a better
   * answer than a 403 for someone who simply has not picked a role yet.
   */
  includesPrefix?: boolean;
};

/**
 * Role gates. Prefixes do not overlap, so order does not matter.
 *
 * Each entry mirrors the `requireRole()` / `requireStaff()` call on the pages
 * below it; `tests/unit/route-access.test.ts` reads every page under `src/app`
 * and fails if the two drift apart in either direction.
 */
export const ROLE_GATES: readonly RoleGate[] = [
  { prefix: '/admin', role: 'moderator' },
  { prefix: '/dashboard/opportunities', role: 'scholar' },
  { prefix: '/dashboard/applications', role: 'scholar' },
  { prefix: '/dashboard/profile', role: 'scholar' },
  { prefix: '/onboarding/scholar', role: 'scholar', includesPrefix: false },
];

function gated(pathname: string, gate: RoleGate): boolean {
  if (pathname.startsWith(`${gate.prefix}/`)) return true;
  return pathname === gate.prefix && gate.includesPrefix !== false;
}

/** The role a path needs, or `null` when any signed-in user may open it. */
export function requiredRoleFor(pathname: string): Role | null {
  // Next redirects a trailing slash away before routing; normalised anyway so a
  // gate can never be skipped by one.
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return ROLE_GATES.find((g) => gated(path, g))?.role ?? null;
}

/** True when `role` may not open `pathname`. */
export function isRoleRefused(pathname: string, role: Role): boolean {
  const required = requiredRoleFor(pathname);
  return required !== null && !hasAtLeast(role, required);
}

/**
 * How to ask "can this caller see record `id`?" — the same read, under the same
 * RLS, that the page itself makes, so the two cannot disagree about who sees what.
 *
 *   - `table`: `select id from <table> where id = $1` as the caller.
 *   - `request_detail`: the board RPC the opportunity page reads, which hides a
 *     closed or expired request as well as a missing one.
 */
export type DetailProbe =
  | {
      kind: 'table';
      table: 'bookings' | 'requests' | 'conversations' | 'verification_requests';
      id: string;
    }
  | { kind: 'request_detail'; id: string }
  /** The id cannot exist — not a UUID, or a required parameter is missing. No query needed. */
  | { kind: 'missing' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type DetailRoute = {
  /** The parent directory; the record id is the one segment after it. */
  parent: string;
  /**
   * Static siblings of `[id]` in the same directory. They win over the dynamic
   * segment in routing, so they must never be probed as ids.
   * `tests/unit/route-access.test.ts` checks this list against the filesystem.
   */
  staticSiblings: readonly string[];
  probe: (id: string) => DetailProbe;
};

/** Every `[id]` detail page whose record is caller-scoped. Mirrors `src/app`. */
export const DETAIL_ROUTES: readonly DetailRoute[] = [
  {
    parent: '/dashboard/requests',
    staticSiblings: [],
    probe: (id) => ({ kind: 'table', table: 'bookings', id }),
  },
  {
    parent: '/dashboard/my-requests',
    staticSiblings: ['new'],
    probe: (id) => ({ kind: 'table', table: 'requests', id }),
  },
  {
    parent: '/dashboard/messages',
    staticSiblings: [],
    probe: (id) => ({ kind: 'table', table: 'conversations', id }),
  },
  {
    parent: '/dashboard/opportunities',
    staticSiblings: [],
    probe: (id) => ({ kind: 'request_detail', id }),
  },
  {
    parent: '/admin/verification',
    staticSiblings: [],
    probe: (id) => ({ kind: 'table', table: 'verification_requests', id }),
  },
];

/**
 * The probe for a request, or `null` when the path names no caller-scoped record
 * (and the proxy should not spend a query on it).
 *
 * Takes the search params too, for the one page that names its record there:
 * `/dashboard/reviews/new?booking=<id>`.
 */
export function detailProbeFor(pathname: string, search: URLSearchParams): DetailProbe | null {
  // Trailing slashes are redirected away by Next before routing; normalise
  // anyway so a probe can never be skipped by one.
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;

  if (path === '/dashboard/reviews/new') {
    const booking = search.get('booking');
    if (!booking || !UUID.test(booking)) return { kind: 'missing' };
    return { kind: 'table', table: 'bookings', id: booking };
  }

  for (const route of DETAIL_ROUTES) {
    if (!path.startsWith(`${route.parent}/`)) continue;
    const rest = path.slice(route.parent.length + 1);
    // Exactly one more segment. Deeper paths are not this page.
    if (rest.length === 0 || rest.includes('/')) return null;
    if (route.staticSiblings.includes(rest)) return null;

    let id: string;
    try {
      id = decodeURIComponent(rest);
    } catch {
      return { kind: 'missing' };
    }
    // Every one of these ids is a uuid column; anything else cannot match a row,
    // and the page's own query would error and fall to `notFound()`.
    return UUID.test(id) ? route.probe(id.toLowerCase()) : { kind: 'missing' };
  }
  return null;
}
