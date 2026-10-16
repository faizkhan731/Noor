import { createBrowserClient } from '@supabase/ssr';

import type { Database } from '@/types/database';

/**
 * Browser client. Carries the anon key and the user's session cookie, so RLS
 * applies in full.
 *
 * Used only for things that genuinely belong in the browser — refreshing a
 * session after a role change, and realtime subscriptions in M6. Reads and
 * writes belong on the server.
 */
export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
