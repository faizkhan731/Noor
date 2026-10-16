import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import type { SupabaseClient, User } from '@supabase/supabase-js';

import type { Database } from '@/types/database';

/**
 * Refresh the session cookie and report who is calling.
 *
 * Must run on every matched request: without it, an expired access token is
 * never rotated and the user is silently signed out mid-session.
 *
 * The response object is threaded through carefully — cookies set by the
 * Supabase client have to end up on the response that is actually returned, and
 * building a fresh NextResponse afterwards is the classic way to drop them.
 */
export async function updateSession(request: NextRequest): Promise<{
  response: NextResponse;
  user: User | null;
  /**
   * The caller's client, already holding the verified session — so the proxy can
   * ask "does this record exist *for this user*?" under RLS without a second
   * auth round trip (ADR-010). Reads only; the proxy never writes.
   */
  supabase: SupabaseClient<Database>;
}> {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // getUser(), never getSession(): the latter trusts a client-writable cookie.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { response, user, supabase };
}
