import type { MetadataRoute } from 'next';
import { connection } from 'next/server';

import { siteConfig } from '@/config/site';
import { getScholarSlugs } from '@/features/scholars/profile-queries';
import { getAllCities, getCityCategoryPairs } from '@/features/search/queries';

/**
 * Sitemap.
 *
 * `/scholars` itself is listed once, without query strings: the filtered
 * permutations are the same inventory sliced differently, and submitting them
 * would be duplicate content. The crawlable paths into that inventory are the
 * city pages, which link onward to individual profiles.
 *
 * At scale this splits via `generateSitemaps()` into chunks — the protocol caps
 * a single file at 50,000 URLs / 50MB. The static and generated sections are
 * kept separate here so that split is mechanical when the time comes.
 *
 * **Rendered per request, deliberately (`connection()` below).** Left static, the
 * route is prerendered at build and *re-prerendered* at runtime whenever a tag it
 * carries (`cities`, `scholars`) is invalidated. On Next 16.2.12 that runtime
 * prerender fails permanently once any `updateTag()` has run in the process: the
 * default `'use cache'` handler's tag-expiry check (`areTagsExpired` in
 * `next/dist/server/lib/incremental-cache/tags-manifest.external.js`) calls
 * `Date.now()` while the lookup still runs in the route's prerender scope, Next's
 * own clock guard aborts the prerender, and a route handler has no dynamic
 * fallback — so every request returned 500 with "Route /sitemap.xml couldn't be
 * rendered statically because it used `Date.now()`" until the server restarted.
 * Admin and onboarding actions call `updateTag('cities' | 'scholars')`, so in
 * production this was a matter of time. Opting out of the prerender removes the
 * failing code path; the reads below are still `'use cache'` functions, so a
 * request costs three in-memory cache hits, not three database round-trips.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();

  const base = siteConfig.url;

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/scholars`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${base}/become-a-scholar`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/about`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${base}/faq`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${base}/pricing`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${base}/contact`, changeFrequency: 'yearly', priority: 0.4 },
    { url: `${base}/privacy`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${base}/terms`, changeFrequency: 'yearly', priority: 0.3 },
    // Higher priority than the other legal pages on purpose: parents searching
    // for whether a tutoring platform vets anyone should be able to find this.
    { url: `${base}/safeguarding`, changeFrequency: 'yearly', priority: 0.5 },
  ];

  const [cities, slugs, pairs] = await Promise.all([
    getAllCities(500),
    getScholarSlugs(5000),
    getCityCategoryPairs(),
  ]);

  // Only cities that actually have scholars. Submitting empty pages trains a
  // crawler to expect thin content from this section of the site.
  const cityRoutes: MetadataRoute.Sitemap = cities
    .filter((c) => c.scholarCount > 0)
    .map((city) => ({
      url: `${base}/${city.countrySlug}/${city.stateSlug}/${city.slug}`,
      changeFrequency: 'weekly',
      priority: 0.7,
    }));

  /*
    City × category, the larger half of the SEO tree (C16).

    `getCityCategoryPairs()` only returns combinations that have a listed scholar,
    which is the same list `generateStaticParams` prebuilds from — so the sitemap
    cannot advertise a page that says "nobody yet", and the two cannot drift.
    Lower priority than the city hub above it: a leaf is narrower, and the hub is
    what should rank for the broad query.
  */
  const categoryRoutes: MetadataRoute.Sitemap = pairs.map((p) => ({
    url: `${base}/${p.countrySlug}/${p.stateSlug}/${p.citySlug}/${p.categorySlug}`,
    changeFrequency: 'weekly',
    priority: 0.6,
  }));

  const scholarRoutes: MetadataRoute.Sitemap = slugs.map((slug) => ({
    url: `${base}/scholars/${slug}`,
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  return [...staticRoutes, ...cityRoutes, ...categoryRoutes, ...scholarRoutes];
}
