import type { MetadataRoute } from 'next';

import { siteConfig } from '@/config/site';
import { BROWSER_THEME_COLOR } from '@/lib/color/tokens';

/**
 * Web app manifest (docs/05 §3).
 *
 * What this is for, and what it is deliberately not:
 *
 * It gives the browser the application's name, language, scope and theme so that
 * an added-to-home-screen shortcut, a Chrome tab strip and an OS share sheet all
 * say "Noor" in the right colours instead of "noor.example.com" in default blue.
 *
 * It is **not** a claim to be an installable offline app. There is no service
 * worker and there will not be one until there is something worth serving
 * offline — a directory whose whole value is fresh availability is a poor
 * candidate, and an install prompt that leads to a shell with stale data is worse
 * than no prompt. `display: 'browser'` states that plainly rather than requesting
 * `standalone` and hoping.
 *
 * The colours are derived, not typed: both come from `BROWSER_THEME_COLOR`, which
 * `viewport.themeColor` in `app/layout.tsx` also reads, so the address-bar tint
 * and the PWA theme cannot disagree — they did, before this existed.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${siteConfig.name} — ${siteConfig.tagline}`,
    short_name: siteConfig.name,
    description: siteConfig.description,
    lang: siteConfig.locale,
    dir: 'ltr',
    start_url: '/',
    scope: '/',
    display: 'browser',
    background_color: BROWSER_THEME_COLOR.light,
    theme_color: BROWSER_THEME_COLOR.light,
    categories: ['education', 'lifestyle'],
    icons: [
      // The one icon that exists as a real asset. Listing a 192px and a 512px PNG
      // we do not have would make the manifest lie, and a browser that cannot
      // fetch a declared icon falls back to a screenshot of the page.
      { src: '/favicon.ico', sizes: 'any', type: 'image/x-icon' },
    ],
  };
}
