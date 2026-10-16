import 'server-only';

import { invalidateScholar } from '@/lib/cache/scholar-tags';
import { createClient } from '@/lib/supabase/server';

/**
 * Hide or restore a review — the one implementation.
 *
 * There were two. `admin.hideReview` (reached from `/admin/reviews`) and the
 * `hideSubject` branch of `moderation.resolveReport` (reached from a report) each
 * wrote `is_hidden` themselves, and they had already drifted in two ways that
 * mattered:
 *
 *   * only the report path called `updateTag('scholars')`, so hiding a review from
 *     the reviews list left it on the cached public profile — the moderator saw it
 *     gone from the admin table and still live to the world. And `scholars` was
 *     never enough on either path: it reaches search and the city pages, not the
 *     profile, whose reads are tagged `scholar:<slug>` and `reviews:<scholarId>`.
 *     Both paths now go through `invalidateScholar()` (`lib/cache/scholar-tags`);
 *   * the report path used `createAdminClient()`, which bypasses RLS. There is no
 *     need: `reviews_staff_moderate` (0006) already grants staff UPDATE, and
 *     `protect_review_content()` (0017) lets `is_staff()` through. Going via the
 *     caller's client means the database re-checks staffness, which is the whole
 *     point of having a boundary underneath the action layer.
 *
 * Not a server action, deliberately: it lives outside `'use server'` so it stays a
 * plain function two actions can call, rather than a third endpoint of its own.
 *
 * Hidden, never deleted. A deleted review cannot be appealed, and the rating
 * aggregates are recomputed from `where not is_hidden` — so hiding already removes
 * it from the scholar's average without destroying the evidence of what was said.
 */
export async function hideReview(
  reviewId: string,
  hidden: boolean,
  reason?: string,
): Promise<{ error: string | null }> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('reviews')
    .update({
      is_hidden: hidden,
      hidden_reason: hidden ? reason?.trim() || 'Hidden by moderation' : null,
    })
    .eq('id', reviewId)
    // The scholar's id and slug come back from the same statement, so the cache
    // invalidation below names the exact profile the review sits on. Staff read
    // every scholar row under `scholars_public_read`.
    .select('id, scholar_id, scholars(slug)');

  if (error) {
    console.error('[hideReview]', error.message);
    return { error: 'Could not update that review.' };
  }

  // Zero rows means RLS refused, not that the work succeeded. Reporting that as
  // success is how a moderation surface comes to lie about what it did.
  if (!data || data.length === 0) {
    return { error: 'That review could not be updated — it may already be gone.' };
  }

  // The profile (`scholar:<slug>` — its rating count and average are recomputed by
  // `refresh_scholar_rating()` on this very update), its review list
  // (`reviews:<scholarId>`) and every list that shows the rating (`scholars`).
  // `updateTag` rather than `revalidateTag`: a moderator who hides a review must
  // see it gone on the next render, not eventually. Same tags on restore.
  const row = data[0]!;
  invalidateScholar({ scholarId: row.scholar_id, slug: row.scholars?.slug ?? null });

  return { error: null };
}
