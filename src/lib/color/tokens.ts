import { oklchStringToHex } from './contrast';

/**
 * The handful of design tokens that have to leave CSS as literal hex.
 *
 * Three consumers cannot read a custom property:
 *
 *  - `next/og` renders through Satori — no `@theme`, no `var()`, no OKLCH;
 *  - `app/manifest.ts` hands `background_color` / `theme_color` to the browser
 *    as plain strings;
 *  - `viewport.themeColor` in `app/layout.tsx` does the same for the mobile
 *    address bar.
 *
 * All three used to be, or would have been, hand-picked approximations. Two of
 * them already were: `viewport.themeColor` shipped `#fbfaf7` and `#0d1f1a`, and
 * the second is a *different colour* from Layl's `--background` — `#011f16` — so
 * the address bar never quite matched the page it framed.
 *
 * So each entry names the token it comes from, repeats that token's own OKLCH
 * literal, and the hex is derived by the project's own converter.
 * `tests/unit/design-tokens.test.ts` parses the real `globals.css` and fails if
 * any literal here stops matching the declaration it claims to be — which turns a
 * silent brand drift into a red build.
 *
 * `scope` says which block declares the token: `theme` is the raw ramp inside
 * `@theme`, `root` the light semantic layer, `dark` the retired Layl override (ADR-012).
 */
export type TokenSource = {
  token: string;
  scope: 'theme' | 'root' | 'dark';
  oklch: string;
};

export const TOKENS = {
  /* Page backgrounds — the browser chrome and the PWA splash. */
  backgroundLight: { token: '--background', scope: 'root', oklch: 'oklch(0.976 0.007 124)' },
  /* The light theme is the one the site presents (ADR-012). These are the
     colours a literal-hex consumer (a future light share card, an email) draws
     with. */
  surfaceLight: { token: '--surface', scope: 'root', oklch: 'oklch(1 0 0)' },
  foregroundLight: { token: '--foreground', scope: 'root', oklch: 'oklch(0.237 0.03 165)' },
  primaryLight: { token: '--color-emerald-700', scope: 'theme', oklch: 'oklch(0.469 0.097 164)' },
  accentLight: { token: '--color-gold-600', scope: 'theme', oklch: 'oklch(0.705 0.118 86)' },
  backgroundDark: { token: '--background', scope: 'dark', oklch: 'oklch(0.215 0.042 168)' },

  /* Layl surfaces and text — the Open Graph cards are set in the dark theme. */
  surfaceDark: { token: '--surface', scope: 'dark', oklch: 'oklch(0.245 0.03 168)' },
  surfaceRaisedDark: { token: '--surface-raised', scope: 'dark', oklch: 'oklch(0.285 0.032 168)' },
  foregroundDark: { token: '--foreground', scope: 'dark', oklch: 'oklch(0.955 0.014 95)' },
  subtleForegroundDark: {
    token: '--subtle-foreground',
    scope: 'dark',
    oklch: 'oklch(0.84 0.016 105)',
  },
  mutedForegroundDark: {
    token: '--muted-foreground',
    scope: 'dark',
    oklch: 'oklch(0.72 0.015 140)',
  },
  borderDark: { token: '--border', scope: 'dark', oklch: 'oklch(0.355 0.034 155)' },

  /* Primary and accent, in their Layl forms. Gold is punctuation, not a fill. */
  primaryDark: { token: '--color-emerald-400', scope: 'theme', oklch: 'oklch(0.725 0.105 164)' },
  accentDark: { token: '--color-gold-400', scope: 'theme', oklch: 'oklch(0.864 0.101 90)' },
  accentSubtleDark: { token: '--accent-subtle', scope: 'dark', oklch: 'oklch(0.32 0.05 82)' },
  /* Text on `--accent-subtle` uses `--accent-on-subtle`, never `--accent-text`:
     gold-300 is AA on the page and short of it on a gold-tinted panel. */
  accentOnSubtleDark: { token: '--color-gold-200', scope: 'theme', oklch: 'oklch(0.92 0.06 88)' },
} as const satisfies Record<string, TokenSource>;

export type TokenName = keyof typeof TOKENS;

/** `#rrggbb` for a named token, derived — never typed by hand. */
export function tokenHex(name: TokenName): string {
  return oklchStringToHex(TOKENS[name].oklch);
}

/**
 * What `viewport.themeColor` and the manifest advertise to the browser.
 * One object so the address-bar tint and the PWA theme cannot disagree again.
 * The site is light-only (ADR-012): `layout.tsx` and `manifest.ts` read `.light`.
 * `.dark` is retained for the retired Layl palette and the Open Graph cards.
 */
export const BROWSER_THEME_COLOR = {
  light: tokenHex('backgroundLight'),
  dark: tokenHex('backgroundDark'),
} as const;
