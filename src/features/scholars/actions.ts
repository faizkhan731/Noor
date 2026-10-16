'use server';

import { z } from 'zod';

import { createAction } from '@/lib/actions/create-action';
import { fail, ok } from '@/lib/actions/errors';
import { createClient } from '@/lib/supabase/server';

/**
 * Save or unsave a scholar.
 *
 * One action for both directions rather than two: the caller says what it wants
 * the state to *be*, not what to toggle. A toggle action races itself — two taps
 * on a slow connection end up in the opposite state from the one the button is
 * showing, and the user has no way to tell.
 *
 * `user_id` comes from the verified session, never from input. `bookmarks_own`
 * would reject anything else, which is the point of having both.
 */
export const setBookmark = createAction(
  {
    name: 'scholar.bookmark',
    schema: z.object({ scholarId: z.string().uuid(), saved: z.boolean() }),
    auth: 'authenticated',
    rateLimit: { bucket: 'bookmark', limit: 120, windowSec: 60 * 60 },
  },
  async (ctx, input) => {
    const supabase = await createClient();

    if (input.saved) {
      const { error } = await supabase
        .from('bookmarks')
        .insert({ user_id: ctx.userId!, scholar_id: input.scholarId });

      // 23505 — already saved, which is success from the user's point of view.
      if (error && error.code !== '23505') {
        console.error('[scholar.bookmark] insert', error.message);
        return fail('INTERNAL', 'Could not save that profile.');
      }
    } else {
      const { error } = await supabase
        .from('bookmarks')
        .delete()
        .eq('user_id', ctx.userId!)
        .eq('scholar_id', input.scholarId);

      if (error) {
        console.error('[scholar.bookmark] delete', error.message);
        return fail('INTERNAL', 'Could not remove that profile.');
      }
    }

    return ok({ saved: input.saved });
  },
);
