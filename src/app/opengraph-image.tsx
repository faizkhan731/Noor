import { ImageResponse } from 'next/og';

import { siteConfig } from '@/config/site';
import { OgCard } from '@/lib/seo/og';
import { OG_CACHE_HEADERS, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/seo/og-theme';

/**
 * The site-wide share card.
 *
 * Sits at the root so it covers every route that does not supply its own —
 * marketing, `/scholars`, the city tree, the legal pages. Before this existed
 * every link to Noor pasted into WhatsApp or Slack rendered as a bare title with
 * no image, which on a product whose growth story is people sharing links is a
 * real cost rather than a nicety (C20 / L7).
 *
 * `/scholars/[slug]` overrides it with a per-scholar card, because that is the
 * link people actually send each other.
 *
 * Reads no request-time API and no uncached data, so it does not make any route
 * dynamic — a metadata image is its own route, not part of the page's render.
 * It does, however, *build* as `ƒ` rather than `○`; see `OG_CACHE_HEADERS` for why
 * and for what stands in for the build-time prerender.
 */
export const alt = `${siteConfig.name} — ${siteConfig.tagline}`;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return new ImageResponse(
    <OgCard
      overline="Verified Islamic scholars"
      title={siteConfig.tagline}
      subtitle="Hafiz, Qari, Alim, Mufti, Imams and Qur’an teachers. Certificates checked by a person. Reviews tied to real engagements."
      facts={['Sanad verification', 'India-wide', 'Free to enquire']}
    />,
    { ...size, headers: OG_CACHE_HEADERS },
  );
}
