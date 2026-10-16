'use server';

import { createAction } from '@/lib/actions/create-action';
import { fail, ok } from '@/lib/actions/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { emailPreferenceSchema, eraseAccountSchema } from './schemas';

/**
 * Erase the signed-in user's account.
 *
 * The SQL function is the boundary: it takes no user id, so it cannot be aimed
 * at anyone else however this action is called, and it refuses for staff. This
 * layer adds the confirmation phrase, the rate limit, and the one thing SQL
 * cannot do — deleting the storage objects, which live outside Postgres.
 */
export const eraseMyAccount = createAction(
  {
    name: 'account.erase',
    schema: eraseAccountSchema,
    // The bucket already existed in lib/rate-limit, unused, waiting for this.
    rateLimit: 'accountDelete',
    rateLimitBy: 'user',
    audit: true,
  },
  async () => {
    const supabase = await createClient();

    const { data, error } = await supabase.rpc('erase_my_account');

    if (error) {
      // 42501 is the staff refusal from the SQL function; anything else is a bug.
      if (error.code === '42501') {
        return fail(
          'FORBIDDEN',
          'Staff accounts are removed by an administrator. Please contact the team.',
        );
      }
      console.error('[account.erase]', error.message);
      return fail('INTERNAL', 'We could not complete the deletion. Nothing has been changed.');
    }

    const result = data as unknown as { already_erased: boolean; storage_paths: string[] } | null;

    // Storage objects are not rows, so no SQL function can remove them. Done
    // after the database work, not before: if this fails the account is still
    // erased, and an orphaned private file is a far smaller problem than a live
    // account whose owner believes it is gone.
    const paths = result?.storage_paths ?? [];
    if (paths.length > 0) {
      const admin = createAdminClient();
      const { error: storageError } = await admin.storage.from('sanad-documents').remove(paths);
      if (storageError) {
        // Logged loudly rather than surfaced: the user's request has been
        // honoured in the database, and there is nothing useful they can do
        // about a storage failure. It needs an operator, not a dialog.
        console.error(
          `[account.erase] orphaned ${paths.length} storage object(s) for an erased account:`,
          storageError.message,
        );
      }
    }

    // The session is gone with the identities, but sign out explicitly so the
    // cookie does not linger in this browser.
    await supabase.auth.signOut();

    return ok({ erased: true, alreadyErased: result?.already_erased ?? false });
  },
);

/**
 * Turn notification email on or off.
 *
 * Writes through the per-user client, so RLS on `profiles` decides whose row is
 * touched — the action never takes an id from the caller.
 */
export const setEmailNotifications = createAction(
  {
    name: 'account.emailPreference',
    schema: emailPreferenceSchema,
    audit: true,
  },
  async (ctx, input) => {
    const supabase = await createClient();

    const { error } = await supabase
      .from('profiles')
      .update({ email_notifications: input.enabled })
      .eq('id', ctx.userId!);

    if (error) {
      console.error('[account.emailPreference]', error.message);
      return fail('INTERNAL', 'We could not save that. Please try again.');
    }

    return ok({ enabled: input.enabled });
  },
);
