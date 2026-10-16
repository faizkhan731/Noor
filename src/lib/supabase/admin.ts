import 'server-only';

import { createClient } from '@supabase/supabase-js';

import type { Database } from '@/types/database';

/**
 * Service-role client. **Bypasses RLS entirely.**
 *
 * `import 'server-only'` above is the guard: importing this module from a Client
 * Component breaks the build rather than shipping the service key to a browser.
 *
 * Legitimate uses are narrow — verification decisions, moderation actions,
 * cron jobs, and anything that must write on behalf of a user who is not the
 * caller. Everything else uses the request-scoped client from ./server, so that
 * RLS remains the enforcement layer rather than a formality.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is not set. The admin client must never fall back to the anon key.',
    );
  }

  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
