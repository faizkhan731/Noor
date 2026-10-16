import { ImageResponse } from 'next/og';

import { SCHOLAR_TITLES, VERIFICATION_LEVELS } from '@/config/site';
import { getScholarBySlug } from '@/features/scholars/profile-queries';
import { OgCard } from '@/lib/seo/og';
import { OG_CACHE_HEADERS, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/seo/og-theme';

/**
 * The per-scholar share card — the one link this product actually travels on.
 *
 * `params` is a **Promise** here (Next 16; ADR-001 delta 9), which is the single
 * easiest thing to get wrong in this file.
 *
 * Data comes from `getScholarBySlug()`, the same cached `scholar_public_profile()`
 * read the page itself uses. That matters twice over: the card cannot show a
 * detail the profile does not (no phone, no email — the RPC's return type cannot
 * express them, PRD TS-1), and it cannot drift from the page, because there is one
 * query.
 *
 * No `generateStaticParams` of its own: it inherits the page's, so exactly the
 * profiles that are prebuilt get prebuilt cards and the rest are generated on
 * first share. A missing or unlisted scholar still returns a valid image — a
 * broken image in a social preview is worse than a generic one, and a 404 here
 * would be cached by the crawler.
 */
export const alt = 'Scholar profile on Noor';
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

const TITLE_LABEL = new Map(SCHOLAR_TITLES.map((t) => [t.value as string, t.label]));

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const scholar = await getScholarBySlug(slug);

  if (!scholar) {
    return new ImageResponse(
      <OgCard
        overline="Islamic scholars"
        title="Find a verified Islamic teacher"
        subtitle="This profile is no longer listed. Browse teachers whose certificates have been checked by hand."
      />,
      { ...size, headers: OG_CACHE_HEADERS },
    );
  }

  const titles = scholar.titles.map((t) => TITLE_LABEL.get(t) ?? t);
  const location = [scholar.cityName, scholar.stateName].filter(Boolean).join(', ');

  /* Only the tiers that mean a person read a certificate carry a badge. Showing
     "Not verified" on a share card would be accurate and gratuitous; showing
     nothing is the honest quiet. */
  const verified =
    scholar.verificationLevel === 'document_verified' ||
    scholar.verificationLevel === 'institution_endorsed';

  const facts = [
    location,
    scholar.yearsExperience != null ? `${scholar.yearsExperience} years’ experience` : '',
    /* The same floor as the profile's AggregateRating: a lone five-star review
       rendered as "5.0" is true and misleading. */
    scholar.ratingCount >= 3
      ? `${scholar.ratingAvg.toFixed(1)} ★ (${scholar.ratingCount})`
      : scholar.teachesOnline
        ? 'Teaches online'
        : '',
  ].filter((f): f is string => f.length > 0);

  return new ImageResponse(
    <OgCard
      overline={titles.slice(0, 3).join(' · ') || 'Islamic teacher'}
      title={scholar.fullName}
      subtitle={scholar.headline}
      badge={verified ? VERIFICATION_LEVELS[scholar.verificationLevel].label : null}
      facts={facts}
    />,
    { ...size, headers: OG_CACHE_HEADERS },
  );
}
