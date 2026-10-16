import { NextRequest, NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * `proxy.ts` — the convenience gate (docs/09 §7), and since ADR-010 the only
 * layer that can still answer 403 or 404 for a signed-in page.
 *
 * Not the security boundary, but its responses still have to be honest: a
 * refused `/admin` answered **200** because the rewrite to `/403` carried no
 * status (Next drops a rewrite's own `status`; the 403 now comes from `/403`
 * being prerendered by `forbidden()`), and the redirects and the rewrite each
 * dropped any session cookies `updateSession` had just rotated.
 *
 * What this cannot show is the status the *browser* receives — that is a property
 * of the rewrite target's prerender, checked against a production build (ADR-010
 * records the measurement). What it does pin is that every refusal is a rewrite
 * to the right target, carrying the CSP, the rotated cookie and `noindex`.
 */

let sessionUser: { app_metadata: Record<string, unknown> } | null = null;

/** What the record probe sees: `true` visible, `false` not, an Error a failed query. */
let probeResult: boolean | Error = true;
const probeCalls: string[] = [];

function fakeSupabase() {
  const answer = () =>
    probeResult instanceof Error
      ? { data: null, error: { message: probeResult.message } }
      : { data: probeResult ? { id: 'row' } : null, error: null };
  return {
    from(table: string) {
      return {
        select: () => ({
          eq: (_col: string, id: string) => ({
            maybeSingle: async () => {
              probeCalls.push(`${table}:${id}`);
              return answer();
            },
          }),
        }),
      };
    },
    rpc: async (fn: string, args: { p_id: string }) => {
      probeCalls.push(`${fn}:${args.p_id}`);
      if (probeResult instanceof Error) return { data: null, error: { message: 'boom' } };
      // A composite-returning function yields a row of nulls, not no row.
      return { data: { id: probeResult ? args.p_id : null }, error: null };
    },
  };
}

vi.mock('@/lib/supabase/proxy-session', () => ({
  updateSession: async (request: NextRequest) => {
    const response = NextResponse.next({ request });
    // A rotated token, as @supabase/ssr writes it on refresh.
    response.cookies.set('sb-test-auth-token', 'rotated', { httpOnly: true, path: '/' });
    return { response, user: sessionUser, supabase: fakeSupabase() };
  },
}));

const { proxy } = await import('@/proxy');

const ID = '0b9a2c5e-3f4d-4c1a-8e7b-1234567890ab';

const req = (path: string, headers: Record<string, string> = {}) =>
  new NextRequest(new URL(path, 'http://localhost:3001'), { headers });

const rewrittenTo = (res: Response) => {
  const target = res.headers.get('x-middleware-rewrite');
  return target ? new URL(target, 'http://localhost:3001').pathname : null;
};

/** Everything a refusal must carry, whichever way it was refused. */
function expectHonestRefusal(res: Response) {
  expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
  expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
  expect((res as NextResponse).cookies.get('sb-test-auth-token')?.value).toBe('rotated');
}

const asRole = (role: string) => {
  sessionUser = { app_metadata: { user_role: role } };
};

describe('proxy', () => {
  beforeEach(() => {
    sessionUser = null;
    probeResult = true;
    probeCalls.length = 0;
  });

  describe('role gates → /403 (prerendered as a 403 by forbidden())', () => {
    it('rewrites a non-staff /admin request to /403', async () => {
      asRole('seeker');
      const res = await proxy(req('/admin/users'));
      expect(rewrittenTo(res)).toBe('/403');
      expectHonestRefusal(res);
    });

    it('refuses a scholar on /admin too — scholar is not staff', async () => {
      asRole('scholar');
      expect(rewrittenTo(await proxy(req('/admin')))).toBe('/403');
    });

    it.each(['/dashboard/opportunities', '/dashboard/applications', '/dashboard/profile/edit'])(
      'rewrites a seeker on scholar-only %s to /403',
      async (path) => {
        asRole('seeker');
        const res = await proxy(req(path));
        expect(rewrittenTo(res)).toBe('/403');
        expectHonestRefusal(res);
      },
    );

    it('checks the role before looking anything up', async () => {
      asRole('seeker');
      await proxy(req(`/dashboard/opportunities/${ID}`));
      expect(probeCalls).toEqual([]);
    });

    it('lets staff through untouched', async () => {
      asRole('moderator');
      const res = await proxy(req('/admin'));
      expect(res.status).toBe(200);
      expect(rewrittenTo(res)).toBeNull();
      expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    });

    it('lets an admin into the scholar-only pages, as the page guard does', async () => {
      asRole('admin');
      expect(rewrittenTo(await proxy(req('/dashboard/opportunities')))).toBeNull();
    });

    it('leaves the /onboarding/scholar resume handler to send a seeker to the role chooser', async () => {
      asRole('seeker');
      expect(rewrittenTo(await proxy(req('/onboarding/scholar')))).toBeNull();
    });
  });

  describe('detail pages → /_not-found (prerendered as a 404)', () => {
    it("rewrites a record the caller cannot see — another user's, or none at all", async () => {
      asRole('seeker');
      probeResult = false;
      const res = await proxy(req(`/dashboard/my-requests/${ID}`));
      expect(probeCalls).toEqual([`requests:${ID}`]);
      expect(rewrittenTo(res)).toBe('/_not-found');
      expectHonestRefusal(res);
    });

    it('passes a visible record through to the page', async () => {
      asRole('seeker');
      probeResult = true;
      const res = await proxy(req(`/dashboard/requests/${ID}`));
      expect(probeCalls).toEqual([`bookings:${ID}`]);
      expect(rewrittenTo(res)).toBeNull();
    });

    it('asks the board RPC for an opportunity', async () => {
      asRole('scholar');
      probeResult = false;
      const res = await proxy(req(`/dashboard/opportunities/${ID}`));
      expect(probeCalls).toEqual([`request_detail:${ID}`]);
      expect(rewrittenTo(res)).toBe('/_not-found');
    });

    it('needs no query for an id that cannot exist', async () => {
      asRole('seeker');
      const res = await proxy(req('/dashboard/messages/not-a-uuid'));
      expect(probeCalls).toEqual([]);
      expect(rewrittenTo(res)).toBe('/_not-found');
    });

    it('fails OPEN when the lookup errors — the page decides, a blip is not a 404', async () => {
      asRole('seeker');
      probeResult = new Error('connection reset');
      const res = await proxy(req(`/dashboard/requests/${ID}`));
      expect(rewrittenTo(res)).toBeNull();
    });

    it('spends no query on a router prefetch', async () => {
      asRole('seeker');
      probeResult = false;
      for (const header of ['next-router-prefetch', 'next-router-segment-prefetch']) {
        const res = await proxy(req(`/dashboard/requests/${ID}`, { rsc: '1', [header]: '1' }));
        expect(rewrittenTo(res)).toBeNull();
      }
      expect(probeCalls).toEqual([]);
    });

    it('lets a server-action POST through to the action, unprobed and unrefused', async () => {
      // A reply posted from a tab opened before the request was taken down: the
      // record is gone, but rewriting the POST would turn the action's own "no
      // longer open" into Next's "Server Action not found" and the error boundary.
      asRole('seeker');
      probeResult = false;
      const post = (path: string) =>
        new NextRequest(new URL(path, 'http://localhost:3001'), {
          method: 'POST',
          headers: { 'next-action': '7fc9577c' },
        });
      expect(rewrittenTo(await proxy(post(`/dashboard/opportunities/${ID}`)))).toBeNull();
      // Nor does the role gate catch it: createAction() enforces the role.
      expect(rewrittenTo(await proxy(post('/admin/users')))).toBeNull();
      expect(probeCalls).toEqual([]);
    });

    it('never probes a static sibling such as /dashboard/my-requests/new', async () => {
      asRole('seeker');
      await proxy(req('/dashboard/my-requests/new'));
      expect(probeCalls).toEqual([]);
    });
  });

  describe('everything else', () => {
    it('carries the rotated cookie onto the signed-in bounce away from /login', async () => {
      asRole('seeker');
      const res = await proxy(req('/login'));
      expect(res.status).toBe(307);
      expect(res.cookies.get('sb-test-auth-token')?.value).toBe('rotated');
      expect(res.headers.get('content-security-policy')).toBeTruthy();
    });

    it('sends a signed-out visitor to /login with next preserved, and noindex', async () => {
      const res = await proxy(req('/dashboard/bookings?tab=open'));
      expect(res.status).toBe(307);
      const location = new URL(res.headers.get('location')!);
      expect(location.pathname).toBe('/login');
      expect(location.searchParams.get('next')).toBe('/dashboard/bookings?tab=open');
      expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
      expect(probeCalls).toEqual([]);
    });

    it('leaves public pages indexable and unprobed', async () => {
      asRole('seeker');
      const res = await proxy(req('/scholars/hafiz-bilal-ahmed'));
      expect(res.headers.get('x-robots-tag')).toBeNull();
      expect(res.headers.get('content-security-policy')).toBeTruthy();
      expect(probeCalls).toEqual([]);
    });
  });
});
