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

  It was two hand-typed hexes, and one was a *different colour* from the
  theme's `--background`, so on a phone the browser chrome never quite met the
  page it framed. The value now comes through the same OKLCH → sRGB conversion as `app/manifest.ts`, which
  reads the same object, and `tests/unit/design-tokens.test.ts` fails if either
  literal drifts from `globals.css`.
*/
export const viewport: Viewport = {
  // Light ivory is the only theme the site presents (ADR-012), whatever the OS
  // prefers — so the address bar is ivory too and native controls draw light.
  themeColor: BROWSER_THEME_COLOR.light,
  colorScheme: 'light',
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
          {/* Inside ThemeProvider, with the rest of the themed tree; outside
              it would not follow the forced theme. */}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
