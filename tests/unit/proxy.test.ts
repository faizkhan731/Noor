import { NextRequest, NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * `proxy.ts` — the convenience gate (docs/09 §7).
 *
 * Not the security boundary, but its responses still have to be honest: a
 * refused `/admin` answered **200** because the rewrite to `/403` carried no
 * status, and the redirects and the rewrite each dropped any session cookies
 * `updateSession` had just rotated.
 */

let sessionUser: { app_metadata: Record<string, unknown> } | null = null;

vi.mock('@/lib/supabase/proxy-session', () => ({
  updateSession: async (request: NextRequest) => {
    const response = NextResponse.next({ request });
    // A rotated token, as @supabase/ssr writes it on refresh.
    response.cookies.set('sb-test-auth-token', 'rotated', { httpOnly: true, path: '/' });
    return { response, user: sessionUser };
  },
}));

const { proxy } = await import('@/proxy');

const req = (path: string) => new NextRequest(new URL(path, 'http://localhost:3001'));

describe('proxy', () => {
  beforeEach(() => {
    sessionUser = null;
  });

  it('answers a non-staff /admin request with HTTP 403, rewritten to /403', async () => {
    sessionUser = { app_metadata: { user_role: 'seeker' } };
    const res = await proxy(req('/admin/users'));
    expect(res.status).toBe(403);
    expect(res.headers.get('x-middleware-rewrite')).toMatch(/\/403$/);
  });

  it('keeps the CSP and the rotated session cookie on the 403 rewrite', async () => {
    sessionUser = { app_metadata: { user_role: 'scholar' } };
    const res = await proxy(req('/admin'));
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(res.cookies.get('sb-test-auth-token')?.value).toBe('rotated');
  });

  it('lets staff through untouched', async () => {
    sessionUser = { app_metadata: { user_role: 'moderator' } };
    const res = await proxy(req('/admin'));
    expect(res.status).toBe(200);
    expect(res.headers.get('x-middleware-rewrite')).toBeNull();
  });

  it('carries the rotated cookie onto the signed-in bounce away from /login', async () => {
    sessionUser = { app_metadata: { user_role: 'seeker' } };
    const res = await proxy(req('/login'));
    expect(res.status).toBe(307);
    expect(res.cookies.get('sb-test-auth-token')?.value).toBe('rotated');
    expect(res.headers.get('content-security-policy')).toBeTruthy();
  });

  it('sends a signed-out visitor to /login with next preserved', async () => {
    const res = await proxy(req('/dashboard/bookings?tab=open'));
    expect(res.status).toBe(307);
    const location = new URL(res.headers.get('location')!);
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('next')).toBe('/dashboard/bookings?tab=open');
  });
});
