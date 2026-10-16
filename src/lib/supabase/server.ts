import 'server-only';

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

import type { Database } from '@/types/database';

/**
 * Request-scoped Supabase client carrying the user's session cookie.
 *
 * Created per call, never memoised at module scope: a cached client on a warm
 * serverless instance would carry one user's session into another user's
 * request. This is the single most consequential mistake available in this file.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Server Components cannot set cookies. Harmless: proxy.ts refreshes
            // the session on every matched request, so the write is not lost.
          }
        },
      },
    },
  );
}

/**
 * The authenticated user, or null.
 *
 * `getUser()` verifies the JWT with the auth server. `getSession()` merely
 * decodes a client-writable cookie and is therefore untrusted — never use it for
 * anything authorisation-relevant (docs/09 §2).
 */
export async function getCurrentUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
