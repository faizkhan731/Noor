import 'server-only';

import { createClient as createSupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/types/database';

/**
 * Cookie-free anon client for **public, cacheable reads**.
 *
 * A `use cache` function cannot call `cookies()` — doing so would opt the whole
 * page out of the static shell. Public scholar data is identical for every
 * visitor, so it does not need a session at all: this client talks to PostgREST
 * as `anon` and its results are safe to cache and share.
 *
 * It carries the **anon** key, so RLS still applies in full. Anything
 * user-specific must use `createClient()` from ./server instead, inside a
 * <Suspense> boundary.
 */
export const publicDb = createSupabaseClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { 'x-noor-surface': 'public-read' } },
  },
);
