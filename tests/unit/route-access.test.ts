import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  DETAIL_ROUTES,
  ROLE_GATES,
  detailProbeFor,
  isRoleRefused,
  requiredRoleFor,
} from '@/lib/auth/route-access';
import type { Role } from '@/lib/auth/redirect';

/**
 * `lib/auth/route-access.ts` — what the proxy refuses before rendering (ADR-010).
 *
 * The proxy is the only layer that can still answer 403 or 404: by the time a
 * page's guard runs, the shell has streamed and the status is committed as 200.
 * But it is a *convenience* layer, so the property that matters most is that it
 * never disagrees with the pages — refusing what a page would show is a bug, and
 * a gate that silently stops covering a page is a 200 nobody notices. Hence the
 * filesystem checks at the bottom: they read every page in `src/app` and compare
 * its guard with this table.
 */

const ID = '0b9a2c5e-3f4d-4c1a-8e7b-1234567890ab';
const params = (q = '') => new URLSearchParams(q);

describe('requiredRoleFor / isRoleRefused', () => {
  it.each([
    ['/admin', 'moderator'],
    ['/admin/users', 'moderator'],
    ['/admin/verification/abc', 'moderator'],
    ['/dashboard/opportunities', 'scholar'],
    ['/dashboard/opportunities/abc', 'scholar'],
    ['/dashboard/applications', 'scholar'],
    ['/dashboard/profile', 'scholar'],
    ['/dashboard/profile/edit', 'scholar'],
    ['/onboarding/scholar/identity', 'scholar'],
    ['/onboarding/scholar/review', 'scholar'],
  ] as const)('%s needs %s', (path, role) => {
    expect(requiredRoleFor(path)).toBe(role);
  });

  it.each([
    '/',
    '/dashboard',
    '/dashboard/saved',
    '/dashboard/saved-searches',
    '/dashboard/requests/abc',
    '/dashboard/my-requests/new',
    '/onboarding/role',
    '/administrator', // a prefix match on the string, not on the segment, would catch this
    '/dashboard/profiles',
  ])('%s needs no particular role', (path) => {
    expect(requiredRoleFor(path)).toBeNull();
  });

  it('leaves the bare /onboarding/scholar handler alone — it sends a seeker to the role chooser', () => {
    expect(requiredRoleFor('/onboarding/scholar')).toBeNull();
  });

  it('cannot be skipped with a trailing slash', () => {
    expect(requiredRoleFor('/admin/')).toBe('moderator');
    expect(requiredRoleFor('/dashboard/profile//')).toBe('scholar');
  });

  it('refuses by rank, so a higher role passes a lower gate', () => {
    expect(isRoleRefused('/admin', 'seeker')).toBe(true);
    expect(isRoleRefused('/admin', 'scholar')).toBe(true);
    expect(isRoleRefused('/admin', 'moderator')).toBe(false);
    expect(isRoleRefused('/admin', 'admin')).toBe(false);
    expect(isRoleRefused('/dashboard/opportunities', 'seeker')).toBe(true);
    expect(isRoleRefused('/dashboard/opportunities', 'scholar')).toBe(false);
    expect(isRoleRefused('/dashboard/opportunities', 'admin')).toBe(false);
    expect(isRoleRefused('/dashboard/saved', 'seeker')).toBe(false);
  });
});

describe('detailProbeFor', () => {
  it('names the table the page reads, under RLS', () => {
    expect(detailProbeFor(`/dashboard/requests/${ID}`, params())).toEqual({
      kind: 'table',
      table: 'bookings',
      id: ID,
    });
    expect(detailProbeFor(`/dashboard/my-requests/${ID}`, params())).toMatchObject({
      table: 'requests',
    });
    expect(detailProbeFor(`/dashboard/messages/${ID}`, params())).toMatchObject({
      table: 'conversations',
    });
    expect(detailProbeFor(`/admin/verification/${ID}`, params())).toMatchObject({
      table: 'verification_requests',
    });
  });

  it('uses the board RPC for an opportunity — it hides closed requests as well as missing ones', () => {
    expect(detailProbeFor(`/dashboard/opportunities/${ID}`, params())).toEqual({
      kind: 'request_detail',
      id: ID,
    });
  });

  it('reads the booking from the query string for /dashboard/reviews/new', () => {
    expect(detailProbeFor('/dashboard/reviews/new', params(`booking=${ID}`))).toEqual({
      kind: 'table',
      table: 'bookings',
      id: ID,
    });
    expect(detailProbeFor('/dashboard/reviews/new', params())).toEqual({ kind: 'missing' });
    expect(detailProbeFor('/dashboard/reviews/new', params('booking=nope'))).toEqual({
      kind: 'missing',
    });
  });

  it('answers "missing" without a query for an id that cannot be a uuid', () => {
    expect(detailProbeFor('/dashboard/requests/not-a-uuid', params())).toEqual({
      kind: 'missing',
    });
    expect(detailProbeFor('/dashboard/requests/%E0%A4%A', params())).toEqual({ kind: 'missing' });
  });

  it('normalises case, so the probe and the page read the same row', () => {
    expect(detailProbeFor(`/dashboard/requests/${ID.toUpperCase()}`, params())).toMatchObject({
      id: ID,
    });
  });

  it('never probes a static sibling of [id]', () => {
    expect(detailProbeFor('/dashboard/my-requests/new', params())).toBeNull();
  });

  it('ignores list pages, deeper paths and unrelated routes', () => {
    expect(detailProbeFor('/dashboard/requests', params())).toBeNull();
    expect(detailProbeFor(`/dashboard/requests/${ID}/extra`, params())).toBeNull();
    expect(detailProbeFor('/dashboard/saved', params())).toBeNull();
    expect(detailProbeFor(`/scholars/${ID}`, params())).toBeNull();
  });

  it('cannot be skipped with a trailing slash', () => {
    expect(detailProbeFor('/dashboard/requests/not-a-uuid/', params())).toEqual({
      kind: 'missing',
    });
  });
});

// ─── The table against the filesystem ─────────────────────────────────────────

const APP = join(process.cwd(), 'src', 'app');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** `src/app/(dashboard)/dashboard/opportunities/[id]/page.tsx` → `/dashboard/opportunities/x`. */
function urlOf(file: string): string {
  const segments = relative(APP, file)
    .split(sep)
    .slice(0, -1)
    .filter((s) => !/^\(.*\)$/.test(s))
    .map((s) => (s.startsWith('[') ? 'x' : s));
  return `/${segments.join('/')}`;
}

/** The role a page's own guard demands, or null for `requireUser` / no guard. */
function guardRole(raw: string): Role | null {
  // Comments first: several pages explain why they call `requireStaff()` and
  // *not* `requireAdmin()`, which a bare match would read as the call.
  const source = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  if (/\brequireAdmin\(/.test(source)) return 'admin';
  if (/\brequireStaff\(/.test(source)) return 'moderator';
  const m = source.match(/\brequireRole\(\s*'(\w+)'/);
  return m ? (m[1] as Role) : null;
}

const pages = walk(APP).filter((f) => f.endsWith(`${sep}page.tsx`));

describe('ROLE_GATES matches the guards on the pages', () => {
  it('found the pages', () => {
    expect(pages.length).toBeGreaterThan(30);
  });

  it.each(pages.map((f) => [urlOf(f), f] as const))(
    '%s: the proxy gate and the page guard demand the same role',
    (url, file) => {
      const guard = guardRole(readFileSync(file, 'utf8'));
      const gate = requiredRoleFor(url);
      // Pages outside the signed-in areas have no guard and no gate.
      expect({ url, gate }).toEqual({ url, gate: guard });
    },
  );

  it('every gate covers at least one real page', () => {
    for (const g of ROLE_GATES) {
      expect(
        pages.some((f) => urlOf(f).startsWith(`${g.prefix}/`) || urlOf(f) === g.prefix),
        g.prefix,
      ).toBe(true);
    }
  });
});

describe('DETAIL_ROUTES matches the [id] directories', () => {
  it.each(DETAIL_ROUTES.map((r) => [r.parent, r] as const))(
    '%s: static siblings are exactly the non-dynamic children with a page',
    (_parent, route) => {
      const dirs = pages
        .map(urlOf)
        .filter((u) => u.startsWith(`${route.parent}/`))
        .map((u) => u.slice(route.parent.length + 1).split('/')[0]!);
      expect(dirs).toContain('x'); // the [id] page exists
      const statics = [...new Set(dirs.filter((d) => d !== 'x'))].sort();
      expect(statics).toEqual([...route.staticSiblings].sort());
    },
  );

  it('every caller-scoped [id] page under /dashboard and /admin has a probe', () => {
    const idPages = pages
      .map(urlOf)
      .filter((u) => /^\/(dashboard|admin)\//.test(u) && u.endsWith('/x'))
      .map((u) => u.slice(0, -2));
    expect([...new Set(idPages)].sort()).toEqual(DETAIL_ROUTES.map((r) => r.parent).sort());
  });
});
