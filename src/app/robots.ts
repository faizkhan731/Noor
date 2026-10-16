import type { MetadataRoute } from 'next';

import { siteConfig } from '@/config/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // Everything behind auth, plus the endpoints that exist only for
        // machines. `/kitchen-sink` is an internal design surface and would
        // otherwise be indexed as thin content.
        disallow: ['/dashboard', '/admin', '/api', '/auth', '/onboarding', '/kitchen-sink', '/403'],
      },
    ],
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
