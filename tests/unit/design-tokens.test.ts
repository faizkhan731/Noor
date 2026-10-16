import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { contrastRatio, oklchToHex, parseOklch } from '@/lib/color/contrast';
import { BROWSER_THEME_COLOR, TOKENS, tokenHex, type TokenName } from '@/lib/color/tokens';
import { CRESCENT_PATH, KHATIM_POINTS, OG_PALETTE } from '@/lib/seo/og-theme';

/**
 * Three consumers need design tokens as literal hex — the Open Graph cards
 * (Satori has no `var()`), `app/manifest.ts`, and `viewport.themeColor`. Each
 * entry in `lib/color/tokens.ts` therefore *claims* to be a particular
 * declaration in `globals.css`.
 *
 * This file checks the claim against the real stylesheet, in the same spirit as
 * the contrast gate and the `'use server'` export gate: change a token and the
 * build fails, rather than every social preview quietly shipping last month's
 * brand colour. Two hand-typed hexes had already drifted this way before the
 * indirection existed (`#0d1f1a` for a `--background` that is `#011f16`).
 */

const CSS = readFileSync(join(process.cwd(), 'src', 'app', 'globals.css'), 'utf8');

/** The text of one top-level block, by its selector. */
function block(selector: string): string {
  const start = CSS.indexOf(selector);
  expect(start, `globals.css has no \`${selector}\` block`).toBeGreaterThanOrEqual(0);
  const open = CSS.indexOf('{', start);
  const end = CSS.indexOf('\n}', open);
  return CSS.slice(open, end);
}

const BLOCKS: Record<TokenSourceScope, string> = {
  // The raw ramp. `@theme inline` further down re-exports the semantic layer as
  // utilities and must not be mistaken for it, hence the exact `@theme {`.
  theme: block('@theme {'),
  root: block(':root {'),
  dark: block('.dark {'),
};

type TokenSourceScope = 'theme' | 'root' | 'dark';

/**
 * Resolve a declaration to an OKLCH literal, following one level of `var()`.
 * The semantic layer is largely aliases — `--background: var(--color-sand-50)` —
 * so without this the test could only cover the raw ramp.
 */
function declaredOklch(scope: TokenSourceScope, token: string): string | null {
  const re = new RegExp(`${token}:\\s*([^;]+);`);
  const match = re.exec(BLOCKS[scope]);
  if (!match) return null;

  const value = match[1]!.trim();
  if (value.startsWith('oklch(')) return value;

  const alias = /^var\((--[a-z0-9-]+)\)$/.exec(value);
  if (!alias) return null;
  // An alias always points into the raw ramp.
  const aliased = new RegExp(`${alias[1]}:\\s*(oklch\\([^)]+\\))`).exec(BLOCKS.theme);
  return aliased ? aliased[1]!.trim() : null;
}

/** Normalise so `0.03` and `.030` compare equal. */
function canonical(oklch: string): string {
  const parsed = parseOklch(oklch);
  expect(parsed, `not an OKLCH colour: ${oklch}`).not.toBeNull();
  return [parsed!.l, parsed!.c, parsed!.h].map((n) => n.toFixed(4)).join(' ');
}

describe('the hex tokens that leave CSS still match globals.css', () => {
  it('names at least the tokens the cards and the manifest depend on', () => {
    // A guard on the guard: if `TOKENS` were emptied this file would pass vacuously.
    expect(Object.keys(TOKENS).length).toBeGreaterThanOrEqual(11);
  });

  for (const [name, source] of Object.entries(TOKENS)) {
    it(`${name} is ${source.token} in ${source.scope}`, () => {
      const declared = declaredOklch(source.scope, source.token);
      expect(
        declared,
        `globals.css ${source.scope === 'theme' ? '@theme' : source.scope} declares no ` +
          `${source.token} resolvable to an OKLCH literal`,
      ).not.toBeNull();

      expect(
        canonical(source.oklch),
        `${name} claims ${source.token} = ${source.oklch}, but globals.css says ${declared}. ` +
          'Update lib/color/tokens.ts — the share cards and the browser theme are ' +
          'shipping the old colour.',
      ).toBe(canonical(declared!));
    });
  }

  it('every hex is derived, never typed', () => {
    for (const name of Object.keys(TOKENS) as TokenName[]) {
      expect(tokenHex(name)).toBe(oklchToHex(parseOklch(TOKENS[name].oklch)!));
      expect(tokenHex(name)).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('the browser theme colours are the two page backgrounds', () => {
    expect(BROWSER_THEME_COLOR.light).toBe(tokenHex('backgroundLight'));
    expect(BROWSER_THEME_COLOR.dark).toBe(tokenHex('backgroundDark'));
    // Named because they are what a reader sees behind the address bar: if these
    // ever converge, one of the two themes has lost its background.
    expect(BROWSER_THEME_COLOR.light).not.toBe(BROWSER_THEME_COLOR.dark);
  });

  it('the OG palette covers every colour a card draws with', () => {
    for (const [key, hex] of Object.entries(OG_PALETTE)) {
      expect(hex, `${key} did not resolve`).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe('a share card is still readable', () => {
  /*
    An Open Graph card is an image with alt text, so WCAG does not formally reach
    it — but it is the first thing most people ever see of this product, at
    thumbnail size, often on a phone in sunlight. Held to AA anyway, and measured
    against the *card's own* background rather than the page's, because the card's
    background is Layl and the earlier version of this palette was assembled from
    light-theme tokens by eye.
  */
  const AA = 4.5;
  const oklch = (name: TokenName) => parseOklch(TOKENS[name].oklch)!;
  const onBackground = (name: TokenName) => contrastRatio(oklch(name), oklch('backgroundDark'));

  it.each([
    ['foregroundDark', 'the title'],
    ['subtleForegroundDark', 'the subtitle'],
    ['mutedForegroundDark', 'the fact chips and the footer'],
    ['accentDark', 'the gold overline'],
    ['primaryDark', 'the footer strapline'],
  ] as [TokenName, string][])('%s clears AA on the card (%s)', (name) => {
    expect(onBackground(name)).toBeGreaterThanOrEqual(AA);
  });

  it('the badge text clears AA on the gold-tinted chip, not just on the card', () => {
    // The mistake this guards is using `--accent-text` here: gold-300 is AA on the
    // page and 4.43:1 on a gold panel, which is how axe caught the verified badge.
    expect(
      contrastRatio(oklch('accentOnSubtleDark'), oklch('accentSubtleDark')),
    ).toBeGreaterThanOrEqual(AA);
  });

  it('the chip outline is a border, not text — 3:1 is the wrong bar for it', () => {
    // Stated as an expectation rather than left implicit: `borderDark` measures
    // ~1.5:1 on the card and that is correct for a 1px hairline whose *content*
    // carries the contrast. If somebody ever puts text in this colour, the test
    // above is the one that should fail.
    expect(onBackground('borderDark')).toBeLessThan(3);
  });
});

describe('OKLCH → sRGB hex', () => {
  it('converts a known in-gamut colour', () => {
    // sand-50, the light page background.
    expect(oklchToHex({ l: 0.99, c: 0.004, h: 95 })).toBe('#fcfcf9');
    expect(oklchToHex({ l: 1, c: 0, h: 0 })).toBe('#ffffff');
    expect(oklchToHex({ l: 0, c: 0, h: 0 })).toBe('#000000');
  });

  it('gamut-maps an out-of-gamut colour by reducing chroma, not by clipping', () => {
    // Far outside sRGB. Naive per-channel clipping drives green to 255 and
    // shifts the hue; chroma reduction keeps it a recognisable green.
    const wild = { l: 0.7, c: 0.4, h: 150 };
    const hex = oklchToHex(wild);
    expect(hex).toMatch(/^#[0-9a-f]{6}$/);

    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    expect(g).toBeGreaterThan(r!);
    expect(g).toBeGreaterThan(b!);
    // The whole point: not blown out to a pure primary.
    expect(g).toBeLessThan(255);

    // Lightness is preserved far better than clipping would preserve it.
    const clipped = { l: wild.l, c: 0, h: wild.h };
    expect(contrastRatio(wild, clipped)).toBeLessThan(1.6);
  });
});

describe('the Noor mark has one copy of its geometry', () => {
  it('CrescentMark draws the shared paths rather than its own', () => {
    const source = readFileSync(
      join(process.cwd(), 'src', 'shared', 'islamic', 'crescent-mark.tsx'),
      'utf8',
    );

    expect(source, 'CrescentMark must import the shared geometry').toMatch(
      /import \{[^}]*CRESCENT_PATH[^}]*\} from '@\/lib\/seo\/og-theme'/,
    );
    // The literal must live in exactly one place: an inlined copy here is how the
    // product mark and the share-card mark drift apart.
    expect(source).not.toContain(CRESCENT_PATH);
    expect(source).not.toContain(KHATIM_POINTS);
    expect(source).toMatch(/d=\{CRESCENT_PATH\}/);
    expect(source).toMatch(/points=\{KHATIM_POINTS\}/);
  });
});
