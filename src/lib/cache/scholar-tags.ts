import 'server-only';

import { updateTag } from 'next/cache';

/**
 * The cache tags behind a scholar's public presence, and the one way a write
 * outside `features/scholars` invalidates them.
 *
 * The reads that carry these tags live in `features/scholars/profile-queries.ts`:
 *
 *   - `getScholarBySlug(slug)`      → `scholar:<slug>`  (the profile, its rating
 *                                     average and count, its Sanad badge)
 *   - `getScholarReviews(id)`       → `reviews:<scholarId>` (the review list)
 *   - search, city pages, similar, featured, the sitemap slug list → `scholars`
 *
 * A moderation or admin write that changes what the public profile shows — hiding
 * a review, suspending its owner, changing the badge — has to name **every** one of
 * them, and features may not import each other, so the moderation slice could not
 * reach the builders in `features/scholars` and had been invalidating only
 * `scholars`. That left a hidden review (and the rating count that included it) on
 * the cached profile for up to a day: `getScholarBySlug` is `cacheLife('days')`.
 *
 * `tests/unit/scholar-tags.test.ts` reads `profile-queries.ts` and fails if the tag
 * strings there stop matching the ones built here, so the two cannot drift
 * silently.
 *
 * `updateTag`, not `revalidateTag`: staff acting on the public surface must see the
 * effect on the next render (ADR-001). ADR-006 applies — on a build-time prerender
 * the first request after the write can still be the old page, once.
 */

export const scholarProfileTag = (slug: string): string => `scholar:${slug}`;
export const scholarReviewsTag = (scholarId: string): string => `reviews:${scholarId}`;
/** Every search, city, similar, featured and sitemap read is tagged with this. */
export const SCHOLARS_LIST_TAG = 'scholars';

export type ScholarRef = {
  /** The scholar's id (= their profile id). Needed for the review list. */
  scholarId?: string | null;
  /** The public slug. Needed for the profile page itself. */
  slug?: string | null;
};

/** The tag list for one scholar, without side effects — what the test asserts on. */
export function scholarTags({ scholarId, slug }: ScholarRef): string[] {
  const tags = [SCHOLARS_LIST_TAG];
  if (slug) tags.push(scholarProfileTag(slug));
  if (scholarId) tags.push(scholarReviewsTag(scholarId));
  return tags;
}

/**
 * Invalidate everything the public sees about one scholar.
 *
 * Over-invalidates on purpose: the review list is cheap to re-read, and the cost of
 * leaving one tag out is a moderation decision that the public does not see.
 */
export function invalidateScholar(ref: ScholarRef): void {
  for (const tag of scholarTags(ref)) updateTag(tag);
}
