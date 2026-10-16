import type { Metadata, Viewport } from 'next';

import { siteConfig } from '@/config/site';
import { BROWSER_THEME_COLOR } from '@/lib/color/tokens';
import { fontVariables } from '@/lib/fonts';
import { ThemeProvider } from '@/shared/theme/theme-provider';
import { Toaster } from '@/shared/ui/toaster';

import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: `${siteConfig.name} — ${siteConfig.tagline}`,
    template: `%s · ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  openGraph: {
    type: 'website',
    siteName: siteConfig.name,
    title: `${siteConfig.name} — ${siteConfig.tagline}`,
    description: siteConfig.description,
    url: siteConfig.url,
    locale: 'en_IN',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${siteConfig.name} — ${siteConfig.tagline}`,
    description: siteConfig.description,
  },
  robots: { index: true, follow: true },
};

/*
  The address-bar tint, derived from `--background` in each theme rather than
  eyeballed.

  It was two hand-typed hexes, and the dark one (`#0d1f1a`) was a *different
  colour* from Layl's `--background` — three steps lighter and less saturated — so
  on a phone the browser chrome never quite met the page it framed. Both values
  now come through the same OKLCH → sRGB conversion as `app/manifest.ts`, which
  reads the same object, and `tests/unit/design-tokens.test.ts` fails if either
  literal drifts from `globals.css`.
*/
export const viewport: Viewport = {
  // Layl is the only theme the site presents (ADR-009), whatever the OS prefers.
  themeColor: BROWSER_THEME_COLOR.dark,
  colorScheme: 'dark',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning is required by next-themes: it writes the theme
    // class onto <html> before hydration to avoid a flash of the wrong theme.
    <html lang="en" dir="ltr" className={`${fontVariables} h-full`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col antialiased">
        <ThemeProvider>
          <a
            href="#main"
            className="sr-only rounded-lg bg-primary px-4 py-2 text-primary-foreground focus-visible:not-sr-only focus-visible:absolute focus-visible:start-4 focus-visible:top-4 focus-visible:z-50"
          >
            Skip to content
          </a>
          {children}
          {/* Inside ThemeProvider: the toaster reads `resolvedTheme`, and outside
              it would render light toasts over Layl. */}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
