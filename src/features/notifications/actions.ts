'use server';

import { z } from 'zod';

import { createAction } from '@/lib/actions/create-action';
import { fail, ok } from '@/lib/actions/errors';
import { createClient } from '@/lib/supabase/server';

/**
 * Mark notifications read.
 *
 * `user_id` is never taken from input — the update is scoped to the verified
 * session, and `notifications_own_update` would reject anything else anyway.
 * Both gates, on purpose.
 */
export const markNotificationsRead = createAction(
  {
    name: 'notifications.markRead',
    // An explicit list, or all of them. Two shapes rather than two actions,
    // because the authorisation and the scoping are identical.
    schema: z.object({ ids: z.array(z.number().int().positive()).max(200).optional() }),
    auth: 'authenticated',
    rateLimit: { bucket: 'notifications:read', limit: 120, windowSec: 60 * 60 },
  },
  async (ctx, input) => {
    const supabase = await createClient();

    let query = supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', ctx.userId!)
      .is('read_at', null);

    if (input.ids && input.ids.length > 0) query = query.in('id', input.ids);

    const { error } = await query;

    if (error) {
      console.error('[notifications.markRead]', error.message);
      return fail('INTERNAL', 'Could not update your notifications.');
    }

    return ok({ read: true });
  },
);
