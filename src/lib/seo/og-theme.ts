import { tokenHex, type TokenName } from '@/lib/color/tokens';

/**
 * The palette the Open Graph cards are painted with.
 *
 * Satori knows nothing about CSS custom properties, `@theme` or OKLCH, so a share
 * card cannot consume `bg-surface` the way a component does — the colours have to
 * arrive as literal hex. Provenance and the drift gate live in
 * `lib/color/tokens.ts`; this file only says which of those tokens a card uses,
 * and under what name.
 *
 * Layl (dark) rather than the light theme, deliberately: a share card is seen at
 * thumbnail size in somebody else's feed, and the deep emerald reads as one
 * confident object where ivory dissolves into whatever chrome surrounds it. It is
 * also the theme `viewport.themeColor` advertises for dark mode, so the two agree.
 */
const OG_TOKENS = {
  background: 'backgroundDark',
  surface: 'surfaceDark',
  surfaceRaised: 'surfaceRaisedDark',
  foreground: 'foregroundDark',
  subtleForeground: 'subtleForegroundDark',
  mutedForeground: 'mutedForegroundDark',
  border: 'borderDark',
  primary: 'primaryDark',
  accent: 'accentDark',
  accentSubtle: 'accentSubtleDark',
  accentOnSubtle: 'accentOnSubtleDark',
} as const satisfies Record<string, TokenName>;

export type OgColour = keyof typeof OG_TOKENS;

export const OG_PALETTE = Object.fromEntries(
  Object.entries(OG_TOKENS).map(([key, token]) => [key, tokenHex(token)]),
) as Record<OgColour, string>;

/** 1200×630 is the size every major consumer crops to. */
export const OG_SIZE = { width: 1200, height: 630 } as const;

export const OG_CONTENT_TYPE = 'image/png';

/**
 * Cache headers for a generated card.
 *
 * `docs/05 §4` asks for "Node runtime, immutable CDN cache" and the second half
 * needs saying out loud, because **these routes build as `ƒ` (dynamic), not `○`.**
 * Under Cache Components, `robots.txt` and `sitemap.xml` prerender — Next
 * serialises their return value itself — but a metadata image handler returns a
 * streaming `Response`, which Next will not evaluate at build. So every crawler
 * fetch renders a PNG unless something in front of us keeps it.
 *
 * `next/og` ships `public, max-age=0, must-revalidate`, i.e. nothing is cached
 * anywhere. This replaces it with a shared-cache lifetime.
 *
 * Not `immutable`, deliberately: the emitted URL carries a hash of the *route
 * file*, not of a scholar's data, so `immutable` would pin a teacher's card to
 * whatever their profile said at deploy time. A day at the edge with a week of
 * stale-while-revalidate gets the caching without the lie.
 */
export const OG_CACHE_HEADERS = {
  'cache-control': 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800',
} as const;

/**
 * The Noor mark, as geometry rather than as a component.
 *
 * `shared/islamic/crescent-mark.tsx` draws the same two paths for the product.
 * Satori cannot render that component — it relies on `currentColor` inheritance —
 * so the card builds its own `<svg>` from these. One copy of the geometry, two
 * renderers, and `tests/unit/design-tokens.test.ts` asserts the component still
 * imports it so the two cannot diverge.
 */
export const CRESCENT_PATH =
  'M16 2a14 14 0 1 0 8.4 25.2A11.2 11.2 0 1 1 24.4 4.8 13.9 13.9 0 0 0 16 2Z';

export const KHATIM_POINTS =
  '23.2,9.6 24.35,12.45 27.2,13.6 24.35,14.75 23.2,17.6 22.05,14.75 19.2,13.6 22.05,12.45';
