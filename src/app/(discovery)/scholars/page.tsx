import type { Metadata } from 'next';
import { Suspense } from 'react';

import { HeroSearch } from '@/features/marketing/components/hero-search';
import { SearchHeader } from '@/features/search/components/search-header';
import { SearchResults, SearchResultsSkeleton } from '@/features/search/components/search-results';
import { breadcrumbLd, jsonLdScript } from '@/lib/seo/json-ld';
import { Container } from '@/shared/layout/container';

export const metadata: Metadata = {
  title: 'Browse scholars',
  description:
    'Search verified Hafiz, Qari, Alim, Mufti, Imam and Islamic teachers by city, language, service and availability.',
  alternates: { canonical: '/scholars' },
};

/**
 * Browse.
 *
 * The page function is deliberately synchronous: it does not await
 * `searchParams`. Everything runtime-dependent lives inside <SearchResults>,
 * behind a Suspense boundary, so the header and search bar prerender into the
 * static shell and only the result set streams (ADR-001).
 *
 * The Suspense `key` is bound to the raw search string, so changing a filter
 * shows the skeleton again rather than leaving stale results on screen while
 * the new ones load.
 */
export default async function ScholarsPage(props: PageProps<'/scholars'>) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(
            breadcrumbLd([
              { name: 'Home', url: '/' },
              { name: 'Scholars', url: '/scholars' },
            ]),
          ),
        }}
      />

      <SearchHeader title="Find a scholar you can trust">
        <HeroSearch />
      </SearchHeader>

      {/* No frieze between the header and the results: the ink band's gold
          hairline is the separator (ADR-008). The results get no ornament at
          all — filter labels and card metadata are the exact 14px surface
          where axe once found 41 failing nodes (Zone 3). */}
      <Container className="py-10 sm:py-14">
        <Suspense fallback={<SearchResultsSkeleton />}>
          <SearchResults searchParams={props.searchParams} />
        </Suspense>
      </Container>
    </>
  );
}
