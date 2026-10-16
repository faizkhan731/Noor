import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // ADR-001: Cache Components gives us PPR by default — a static shell ships
  // immediately and only personal islands stream. The build fails on any uncached
  // async access outside <Suspense>, which is exactly the discipline we want.
  cacheComponents: true,

  experimental: {
    // ADR-010: `forbidden()` and `app/forbidden.tsx`, so a refused request can
    // answer HTTP 403. `/403` calls `forbidden()` and is prerendered as a 403;
    // the proxy rewrites refusals to it. Without this the only 403 the app could
    // produce was a page saying "403" with a 200 status.
    authInterrupts: true,
  },

  images: {
    // Next 16 defaults qualities to [75]; we allow one higher tier for scholar
    // portraits, which are the most scrutinised images on the site.
    qualities: [75, 90],
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: '*.supabase.co', pathname: '/storage/v1/object/public/**' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' }, // Google OAuth avatars
    ],
  },

  // Headers that never vary, so they belong in the static config. The
  // Content-Security-Policy is set in proxy.ts instead — not because it varies
  // (it does not; there is no nonce, see ADR-002) but because it must be applied
  // to the redirects and rewrites the proxy itself produces, which never reach
  // this layer.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
