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
 *     need. Both paths call `moderate_review()` (0046) with the caller's own
 *     session, and the function checks `is_staff()` — and, for a safeguarding
 *     report, `is_admin()` — itself, so the database re-checks staffness, which
 *     is the whole point of having a boundary underneath the action layer. It is
 *     `security definer` only because `audit_log` has no client grant.
 *
 * Not a server action, deliberately: it lives outside `'use server'` so it stays a
 * plain function two actions can call, rather than a third endpoint of its own.
 * Neither action writes its own audit row for the hide: `moderate_review()` does,
 * with a before/after, so there is exactly one row per change and none for a
 * no-op.
 *
 * Hidden, never deleted. A deleted review cannot be appealed, and the rating
 * aggregates are recomputed from `where not is_hidden` — so hiding already removes
 * it from the scholar's average without destroying the evidence of what was said.
 */
export async function hideReview(
  reviewId: string,
  hidden: boolean,
  reason?: string,
  /** The report this answers, when it comes from the queue — see below. */
  reportId?: string,
): Promise<{ error: string | null }> {
  const supabase = await createClient();

  // `moderate_review()` (migration 0046) does the update and writes the audit
  // row — `review.hide` / `review.restore`, `is_hidden` before and after, the
  // reason — in one transaction. It used to be one `moderation.hideReview` row
  // with no payload for both directions, so the trail could not say whether a
  // review had been hidden or restored. `reportId` lands in `after.report_id`,
  // which `read_audit_log()` partitions: a review hidden over a safeguarding
  // report is not announced to moderators through the trail.
  const { data, error } = await supabase.rpc('moderate_review', {
    p_review_id: reviewId,
    p_hidden: hidden,
    p_reason: reason?.trim() || undefined,
    p_report_id: reportId,
  });

  if (error) {
    // 42501 — not staff, or a moderator acting on a safeguarding report.
    if (error.code === '42501') return { error: 'You cannot change that review.' };
    // P0002 — the review is gone.
    if (error.code === 'P0002') {
      return { error: 'That review could not be updated — it may already be gone.' };
    }
    console.error('[hideReview]', error.message);
    return { error: 'Could not update that review.' };
  }

  // The profile (`scholar:<slug>` — its rating count and average are recomputed by
  // `refresh_scholar_rating()` on this very update), its review list
  // (`reviews:<scholarId>`) and every list that shows the rating (`scholars`).
  // `updateTag` rather than `revalidateTag`: a moderator who hides a review must
  // see it gone on the next render, not eventually. Same tags on restore.
  const row = data?.[0];
  if (row) invalidateScholar({ scholarId: row.scholar_id, slug: row.slug ?? null });

  return { error: null };
}
