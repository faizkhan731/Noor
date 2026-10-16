'use server';

import { updateTag } from 'next/cache';

import { createAction } from '@/lib/actions/create-action';
import { fail, ok } from '@/lib/actions/errors';
import { hashIdentifier } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

// Only async functions may be exported from a `'use server'` file, which is why
// every schema lives in ./schemas.ts — see the note at the top of that file.
import { contactFormSchema, deleteTestimonialSchema, testimonialSchema } from './schemas';

/**
 * The contact form (PRD C11, P0, scheduled for M1).
 *
 * Four gates, in the order `createAction()` runs them — cheapest and most abusable
 * first, so a flood is rejected before it costs a database round trip:
 *
 *   1. **Rate limit** — the `contact` bucket, 3/hour/IP, which has been defined in
 *      `lib/rate-limit` and docs/08 §6 since M3 and had nothing consuming it.
 *   2. **Turnstile** — required, and it fails closed: with a secret configured and
 *      no token supplied the request is refused.
 *   3. **Zod**, including the honeypot, which is rejected as a validation failure
 *      before the handler runs.
 *   4. The handler, which is the only writer to `contact_messages` — there is no
 *      INSERT grant for `anon` or `authenticated`, so PostgREST is not a way round
 *      any of the above (migration 0035).
 *
 * `auth: 'public'`, because the people most likely to need this are exactly the
 * ones without an account: a parent who has not signed up, or a scholar appealing a
 * rejection they cannot get past. Requiring sign-in to report a safeguarding
 * concern would be the wrong trade.
 *
 * `audit: true` deliberately, even though the sender is anonymous: it records that
 * a submission happened, from which hashed IP, when — which is what an abuse
 * investigation needs and what the row alone does not prove.
 */
export const submitContactForm = createAction(
  {
    name: 'contact.submit',
    schema: contactFormSchema,
    auth: 'public',
    rateLimit: 'contact',
    rateLimitBy: 'ip',
    turnstile: true,
    audit: true,
  },
  async (ctx, input) => {
    // The service-role client because the actor is not a user: `contact_messages`
    // has no client INSERT path at all, which is what makes the gates above the
    // only way in.
    const { error } = await createAdminClient()
      .from('contact_messages')
      .insert({
        topic: input.topic,
        name: input.name,
        email: input.email,
        message: input.message,
        // Hashed, never the address (docs/04 §5). Enough to recognise a repeat
        // abuser across submissions without us holding an IP.
        ip_hash: ctx.ip ? hashIdentifier(ctx.ip) : null,
        user_agent: ctx.userAgent,
      });

    if (error) {
      console.error('[contact.submit]', error.message);
      return fail('INTERNAL', 'We could not send that. Please try again in a moment.');
    }

    // Staff notification and its email are a database trigger, not a call from
    // here (migration 0035): the notification commits in the same transaction as
    // the message, so a message can never be stored with nobody told about it.
    return ok({
      // Echoed back so the confirmation can name the queue honestly — a
      // safeguarding message really does go somewhere different.
      topic: input.topic,
    });
  },
);

/**
 * Create or edit a home-page testimonial (PRD C8, docs/08 §5).
 *
 * `auth: 'admin'`, and that is the database's decision rather than this file's:
 * `testimonials_admin_write` (migration 0006) is
 * `for all to authenticated using (is_admin()) with check (is_admin())`, so a
 * moderator's write matches no rows however this action is configured. docs/08 §5
 * listed `upsertTestimonial` under "all staff", which was wrong in the same way the
 * suspension entry was wrong in the other direction — the doc has been corrected to
 * match the boundary rather than the boundary loosened to match the doc. Curating
 * what the home page says in a family's voice is an editorial act, not triage.
 *
 * The caller's own client, never `createAdminClient()`: RLS is the boundary and it
 * has to be given the chance to refuse. A zero-row result is therefore reported as
 * a refusal, not as success — silence there would tell an admin the home page had
 * changed when it had not.
 */
export const upsertTestimonial = createAction(
  {
    name: 'testimonial.upsert',
    schema: testimonialSchema,
    auth: 'admin',
    rateLimit: { bucket: 'admin:testimonial', limit: 60, windowSec: 60 * 60 },
    audit: true,
  },
  async (_ctx, input) => {
    const supabase = await createClient();

    const row = {
      quote: input.quote,
      author_name: input.authorName,
      author_role: input.authorRole || null,
      author_city: input.authorCity || null,
      rating: input.rating ?? null,
      is_published: input.isPublished,
      sort_order: input.sortOrder,
    };

    const { data, error } = input.id
      ? await supabase.from('testimonials').update(row).eq('id', input.id).select('id')
      : await supabase.from('testimonials').insert(row).select('id');

    if (error) {
      console.error('[testimonial.upsert]', error.message);
      return fail('INTERNAL', 'Could not save that testimonial.');
    }

    if (!data || data.length === 0) {
      return fail('FORBIDDEN', 'That testimonial could not be saved — admins only.');
    }

    // `updateTag`, not `revalidateTag`: an admin who publishes a testimonial and
    // then opens the home page must see it. `getTestimonials()` is a `'use cache'`
    // read tagged `testimonials`, and a rebuild does not invalidate it, so a missing
    // call here looks exactly like a working save with a broken home page.
    updateTag('testimonials');

    return ok({ id: data[0].id, published: input.isPublished });
  },
);

/**
 * Remove a testimonial.
 *
 * A hard delete, unlike a review — a review is somebody's account of an
 * engagement and hiding preserves the record, whereas a testimonial is marketing
 * copy we chose to print. There is nothing to appeal and nothing to keep.
 */
export const deleteTestimonial = createAction(
  {
    name: 'testimonial.delete',
    schema: deleteTestimonialSchema,
    auth: 'admin',
    rateLimit: { bucket: 'admin:testimonial', limit: 60, windowSec: 60 * 60 },
    audit: true,
  },
  async (_ctx, input) => {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from('testimonials')
      .delete()
      .eq('id', input.id)
      .select('id');

    if (error) {
      console.error('[testimonial.delete]', error.message);
      return fail('INTERNAL', 'Could not remove that testimonial.');
    }

    if (!data || data.length === 0) {
      return fail('FORBIDDEN', 'That testimonial could not be removed — admins only.');
    }

    updateTag('testimonials');

    return ok({ deleted: true });
  },
);
