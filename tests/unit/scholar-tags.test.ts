import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The cache tags a moderation write must invalidate on a scholar's public profile.
 *
 * Hiding a review once called only `updateTag('scholars')`, which reaches search
 * and the city pages and **not** the profile: `getScholarBySlug` is tagged
 * `scholar:<slug>` and `getScholarReviews` is tagged `reviews:<scholarId>`. The
 * hidden review — and the rating count that still included it — stayed on the
 * public profile for up to a day.
 *
 * The builders live in `src/lib/cache/scholar-tags.ts` because features may not
 * import each other; the reads live in `features/scholars/profile-queries.ts`. This
 * test is the bridge: it reads the real source of the reads and fails if the tag
 * strings there ever stop matching the ones the writers build.
 */

const updateTag = vi.fn();
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ updateTag: (tag: string) => updateTag(tag) }));

const { invalidateScholar, scholarTags, scholarProfileTag, scholarReviewsTag, SCHOLARS_LIST_TAG } =
  await import('@/lib/cache/scholar-tags');

describe('scholar cache tags', () => {
  beforeEach(() => updateTag.mockClear());

  it('match the tags the profile reads are cached under', () => {
    const source = readFileSync(
      join(process.cwd(), 'src/features/scholars/profile-queries.ts'),
      'utf8',
    );
    // The literal template strings in `cacheTag(...)`, as the reads write them.
    expect(source).toContain('cacheTag(`scholar:${slug}`)');
    expect(source).toContain('cacheTag(`reviews:${scholarId}`)');
    expect(source).toMatch(/cacheTag\('scholars'/);

    expect(scholarProfileTag('hafiz-bilal')).toBe('scholar:hafiz-bilal');
    expect(scholarReviewsTag('abc')).toBe('reviews:abc');
    expect(SCHOLARS_LIST_TAG).toBe('scholars');
  });

  it('names the profile, its reviews and the lists for one scholar', () => {
    expect(scholarTags({ scholarId: 'id-1', slug: 'hafiz-bilal' })).toEqual([
      'scholars',
      'scholar:hafiz-bilal',
      'reviews:id-1',
    ]);
  });

  it('still invalidates the lists when the slug or id is unknown', () => {
    expect(scholarTags({})).toEqual(['scholars']);
    expect(scholarTags({ scholarId: 'id-1', slug: null })).toEqual(['scholars', 'reviews:id-1']);
  });

  it('calls updateTag for every tag', () => {
    invalidateScholar({ scholarId: 'id-1', slug: 'hafiz-bilal' });
    expect(updateTag.mock.calls.map((c) => c[0])).toEqual([
      'scholars',
      'scholar:hafiz-bilal',
      'reviews:id-1',
    ]);
  });
});
