import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { contrastRatio, parseOklch, type Oklch } from '@/lib/color/contrast';

/**
 * Colour contrast is a promise the PRD makes (§7: WCAG 2.2 AA). A promise that
 * isn't tested is a hope, so this reads the real token file and checks the pairs
 * that actually ship.
 *
 * This test has already caught one live failure: the gold CTA shipped white text
 * on gold-600 at ~1.9:1.
 */

const SRC = join(process.cwd(), 'src');
const CSS = readFileSync(join(SRC, 'app/globals.css'), 'utf8');

function walkSource(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walkSource(path, out);
    else if (path.endsWith('.ts') || path.endsWith('.tsx')) out.push(path);
  }
  return out;
}

/** Pull every `--color-*: oklch(...)` declaration out of the @theme block. */
function readTokens(): Record<string, Oklch> {
  const tokens: Record<string, Oklch> = {};
  const re = /--color-([a-z0-9-]+):\s*(oklch\([^)]+\))/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(CSS)) !== null) {
    const parsed = parseOklch(m[2]);
    if (parsed) tokens[m[1]] = parsed;
  }
  return tokens;
}

const t = readTokens();

/** Semantic values that are literal rather than a var() alias. */
const LAYL_SURFACE = parseOklch('oklch(0.245 0.030 168)')!;
const LAYL_FOREGROUND = parseOklch('oklch(0.955 0.010 120)')!;
const LAYL_MUTED = parseOklch('oklch(0.72 0.015 140)')!;
const LAYL_ACCENT_SUBTLE = parseOklch('oklch(0.32 0.050 82)')!;
const LAYL_SUNKEN = parseOklch('oklch(0.195 0.028 168)')!;

/**
 * Status colours used as *text*, which is a different bar from the raw ramp.
 *
 * `--color-success` / `--color-danger` are tuned for fills, badges and borders,
 * where WCAG 1.4.11 asks 3:1. Used as text they need 4.5:1 and did not have it:
 * success measured 3.17:1 and danger 4.29:1 on light, danger 3.45:1 on Layl —
 * the last of those being the account-deletion warning, which is exactly the
 * text that must not be hard to read.
 *
 * Found by the first accessibility audit of the *signed-in* routes. The public
 * routes had been at zero for months; nothing had ever run axe behind auth.
 */
const SUCCESS_TEXT = parseOklch('oklch(0.50 0.13 155)')!;
const DANGER_TEXT = parseOklch('oklch(0.52 0.17 27)')!;
const LAYL_SUCCESS_TEXT = parseOklch('oklch(0.70 0.13 155)')!;
const LAYL_DANGER_TEXT = parseOklch('oklch(0.72 0.17 27)')!;
const WHITE = parseOklch('oklch(1 0 0)')!;

const AA_TEXT = 4.5;
// There is deliberately no AA_LARGE constant. Every text pairing in the app is
// held to 4.5:1: the one place that used the 3:1 large-text allowance was
// `--muted-foreground`, and that allowance turned out to be the defect rather
// than a concession — see the muted-text block below.

describe('design tokens are parseable', () => {
  it('finds the full emerald, gold and sand ramps', () => {
    expect(Object.keys(t).length).toBeGreaterThanOrEqual(30);
    for (const key of ['emerald-600', 'gold-500', 'gold-700', 'sand-50', 'sand-900']) {
      expect(t[key], `missing token --color-${key}`).toBeDefined();
    }
  });
});

describe('light theme meets WCAG AA', () => {
  const cases: Array<[string, Oklch, Oklch, number]> = [
    ['body text (sand-900 on sand-50)', t['sand-900'], t['sand-50'], AA_TEXT],
    ['subtle text (sand-700 on sand-50)', t['sand-700'], t['sand-50'], AA_TEXT],
    ['body text on white surface', t['sand-900'], WHITE, AA_TEXT],
    ['primary button (white on emerald-600)', WHITE, t['emerald-600'], AA_TEXT],
    ['gold CTA (emerald-950 on gold-500)', t['emerald-950'], t['gold-500'], AA_TEXT],
    ['accent text (gold-700 on sand-50)', t['gold-700'], t['sand-50'], AA_TEXT],
    ['subtle chip (emerald-800 on emerald-50)', t['emerald-800'], t['emerald-50'], AA_TEXT],
    // This pairing is what --accent-on-subtle exists for. The badge used to draw
    // --accent-text (gold-700) here, which is AA on the page but 4.43:1 on
    // gold-100 — so this case passed while the rendered component failed. Assert
    // the token the component actually uses.
    ['verified badge (accent-on-subtle on accent-subtle)', t['gold-800'], t['gold-100'], AA_TEXT],
    ['accent text on the page, not on gold', t['gold-700'], t['sand-50'], AA_TEXT],
    ['success text on the page', SUCCESS_TEXT, t['sand-50'], AA_TEXT],
    ['success text on a card', SUCCESS_TEXT, WHITE, AA_TEXT],
    ['success text on a sunken panel', SUCCESS_TEXT, t['sand-100'], AA_TEXT],
    ['danger text on the page', DANGER_TEXT, t['sand-50'], AA_TEXT],
    ['danger text on a card', DANGER_TEXT, WHITE, AA_TEXT],
    ['danger text on a sunken panel', DANGER_TEXT, t['sand-100'], AA_TEXT],
  ];

  it.each(cases)('%s', (_label, fg, bg, min) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(min);
  });

  /**
   * `--muted-foreground` used to be sand-500 and this used to assert only
   * `AA_LARGE`, on the assumption that muted text is decorative. It is not: the
   * token labels form hints, filter counts and card metadata at `text-xs`, which
   * is normal-size text. The allowance was the bug — axe found 41 failing nodes
   * on `/scholars` the moment the filter panel came back. It is sand-600 now, and
   * this holds it to the text threshold on every surface it is used on.
   */
  describe('muted text meets AA for normal text on every light surface', () => {
    const surfaces: Array<[string, Oklch]> = [
      ['page background (sand-50)', t['sand-50']],
      ['white surface', WHITE],
      ['sunken surface (sand-100)', t['sand-100']],
    ];

    it.each(surfaces)('muted-foreground on %s', (_label, bg) => {
      expect(contrastRatio(t['sand-600'], bg)).toBeGreaterThanOrEqual(AA_TEXT);
    });
  });
});

describe('Layl (dark) theme meets WCAG AA', () => {
  const cases: Array<[string, Oklch, Oklch, number]> = [
    ['body text on background', LAYL_FOREGROUND, t['emerald-950'], AA_TEXT],
    ['body text on raised surface', LAYL_FOREGROUND, LAYL_SURFACE, AA_TEXT],
    ['muted text on background', LAYL_MUTED, t['emerald-950'], AA_TEXT],
    ['primary button (emerald-950 on emerald-400)', t['emerald-950'], t['emerald-400'], AA_TEXT],
    ['accent text (gold-300 on background)', t['gold-300'], t['emerald-950'], AA_TEXT],
    ['gold CTA (emerald-950 on gold-500)', t['emerald-950'], t['gold-500'], AA_TEXT],
    // Layl's --accent-subtle is a dark gold, so --accent-on-subtle lightens here
    // rather than darkening. Same badge, opposite direction.
    [
      'verified badge on Layl (gold-200 on accent-subtle)',
      t['gold-200'],
      LAYL_ACCENT_SUBTLE,
      AA_TEXT,
    ],
    ['success text on Layl background', LAYL_SUCCESS_TEXT, t['emerald-950'], AA_TEXT],
    ['success text on a Layl surface', LAYL_SUCCESS_TEXT, LAYL_SURFACE, AA_TEXT],
    ['success text on a Layl sunken panel', LAYL_SUCCESS_TEXT, LAYL_SUNKEN, AA_TEXT],
    ['danger text on Layl background', LAYL_DANGER_TEXT, t['emerald-950'], AA_TEXT],
    ['danger text on a Layl surface', LAYL_DANGER_TEXT, LAYL_SURFACE, AA_TEXT],
    ['danger text on a Layl sunken panel', LAYL_DANGER_TEXT, LAYL_SUNKEN, AA_TEXT],
  ];

  it.each(cases)('%s', (_label, fg, bg, min) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(min);
  });
});

/**
 * WCAG 2.2 adds 2.4.11 Focus Appearance: the focus indicator itself needs 3:1
 * against what sits next to it. The 2px `outline-offset` means the ring lands on
 * whatever the control sits *on*, not on the control — so the backgrounds it must
 * survive are the page and card surfaces of both themes.
 *
 * This block used to open by asserting that "one global rule in globals.css draws
 * every focus ring in the app". **That premise was false**, and its being false is
 * exactly what let a defect ship: six declarations
 * (`shared/ui/button.tsx` — every button; `shared/ui/field.tsx` — every input,
 * select and textarea; `otp-input.tsx`; `review-form.tsx`; `how-it-works.tsx`
 * twice) overrode the global rule with `var(--color-emerald-500)`, the exact ramp
 * step `--focus-ring` was introduced to replace. Measured: 3.05:1 on the light
 * sunken panel — the "passing by 0.05" figure that decision explicitly rejected —
 * and 4.86:1 on a Layl surface where the token gives 9.67:1, i.e. half the
 * contrast thrown away. Measuring the token while the components shipped a
 * different colour is how it survived four milestones.
 *
 * Components legitimately redeclare the ring: a `peer-`/`group-has-` variant
 * cannot be expressed by the `:focus-visible` rule alone. So the fix is not "never
 * redeclare" — it is "always redeclare with the token", which the scanner below
 * enforces against the real source tree.
 */
describe('focus ring meets WCAG 2.4.11 on every surface it lands on', () => {
  // Read from the token file, never retyped. A hardcoded copy of this value is
  // how the first draft of this test "failed": it was measuring a colour the app
  // does not ship.
  const LIGHT_RING = t['emerald-600'];
  const LAYL_RING = t['emerald-300'];
  const NON_TEXT = 3;

  const cases: Array<[string, Oklch, Oklch]> = [
    ['ivory page (sand-50)', LIGHT_RING, t['sand-50']],
    ['white card', LIGHT_RING, WHITE],
    ['sunken panel (sand-100)', LIGHT_RING, t['sand-100']],
    ['Layl page (emerald-950)', LAYL_RING, t['emerald-950']],
    ['Layl raised surface', LAYL_RING, LAYL_SURFACE],
  ];

  it.each(cases)('ring is discernible against %s', (_label, ring, bg) => {
    expect(contrastRatio(ring, bg)).toBeGreaterThanOrEqual(NON_TEXT);
  });

  it('the rule reads the semantic token, and each theme maps it as measured', () => {
    expect(
      /:focus-visible\s*\{[^}]*outline:\s*2px\s+solid\s+var\(--focus-ring\)/.test(CSS),
      'the global :focus-visible rule no longer uses var(--focus-ring)',
    ).toBe(true);
    expect(
      /--focus-ring:\s*var\(--color-emerald-600\)/.test(CSS),
      'light --focus-ring changed — remeasure LIGHT_RING',
    ).toBe(true);
    expect(
      /--focus-ring:\s*var\(--color-emerald-300\)/.test(CSS),
      'Layl --focus-ring changed — remeasure LAYL_RING',
    ).toBe(true);
  });

  /**
   * The measurements above are worth nothing if a component draws its own ring in
   * a different colour, which is precisely what happened. So: read the real source
   * tree and require every outline *colour* in it to be the semantic token.
   *
   * `outline-2` (width), `outline-offset-2` and the outline-style keywords are not
   * colours and are skipped — this is deliberately narrow, so that the only thing
   * that can fail is a hand-picked ring colour.
   */
  const OUTLINE_STYLE_KEYWORDS = new Set(['none', 'hidden', 'solid', 'dashed', 'dotted', 'double']);
  const ALLOWED_OUTLINE_COLOUR = '[var(--focus-ring)]';

  /** Every Tailwind outline-*colour* utility in a source file, in source order. */
  function outlineColours(source: string): string[] {
    const found: string[] = [];
    const re = /\boutline-(\[[^\]]+\]|[a-z0-9-]+(?:\/\d+)?)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(source)) !== null) {
      const value = m[1];
      if (value === 'offset' || value.startsWith('offset-')) continue; // outline-offset-2
      if (/^\d+(?:\.\d+)?$/.test(value)) continue; // outline-2 — a width
      if (/^\[\d*\.?\d+(?:px|rem|em)\]$/.test(value)) continue; // outline-[3px] — a width
      if (OUTLINE_STYLE_KEYWORDS.has(value)) continue;
      found.push(value);
    }
    return found;
  }

  /**
   * `app/global-error.tsx` replaces the whole document, so `globals.css` — and
   * therefore every token — is unavailable to it by construction. It is the one
   * file allowed to name colours literally, and the price of that exemption is the
   * `global-error` cases measured below: the exemption is from the token, not from
   * the contrast requirement.
   */
  const LITERAL_COLOUR_EXEMPT = new Set(['app/global-error.tsx']);

  const filesDeclaringRings = walkSource(SRC)
    .map((path) => ({ name: path.slice(SRC.length + 1), source: readFileSync(path, 'utf8') }))
    .filter(({ name }) => !LITERAL_COLOUR_EXEMPT.has(name.split('/').join('/')))
    .filter(({ source }) => outlineColours(source).length > 0);

  describe('no component draws a focus ring in a colour of its own', () => {
    it('finds the components that redeclare a ring, so an empty pass is impossible', () => {
      // button, field, choice-group, otp-input, login-form, review-form,
      // save-button, how-it-works. If a refactor drops below this the scan has
      // stopped seeing the source tree rather than the codebase having improved.
      expect(filesDeclaringRings.length).toBeGreaterThanOrEqual(6);
    });

    it.each(filesDeclaringRings.map((f) => [f.name, f.source] as const))('%s', (_name, source) => {
      expect(outlineColours(source).filter((v) => v !== ALLOWED_OUTLINE_COLOUR)).toEqual([]);
    });

    it('the scan detects the defect it was written for', () => {
      // Guarding the guard: these are the two literal shapes that shipped. If the
      // regex stops matching them, every assertion above passes vacuously.
      expect(
        outlineColours(
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-emerald-500)]',
        ),
      ).toEqual(['[var(--color-emerald-500)]']);
      expect(
        outlineColours(
          'group-has-[#hiw-seeker:focus-visible]:outline-offset-2 group-has-[#hiw-seeker:focus-visible]:outline-[var(--color-emerald-500)]',
        ),
      ).toEqual(['[var(--color-emerald-500)]']);
      // A bare ramp utility is the other way to write the same mistake.
      expect(outlineColours('focus-visible:outline-emerald-500')).toEqual(['emerald-500']);
      // And the correct form is seen, then allowed.
      expect(
        outlineColours('focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]'),
      ).toEqual([ALLOWED_OUTLINE_COLOUR]);
    });
  });
});

/**
 * `app/global-error.tsx` cannot read a token (see LITERAL_COLOUR_EXEMPT above), so
 * its literal colours are measured here instead. It renders when the root layout
 * itself has failed, which is the worst moment for it to be unreadable.
 */
describe('the global error document is legible without the stylesheet', () => {
  // Layl only (ADR-009): the page no longer carries an ivory variant.
  const GE_DARK_BG = parseOklch('oklch(0.16 0.028 168)')!;
  const GE_DARK_FG = parseOklch('oklch(0.955 0.01 120)')!;
  const GE_DARK_MUTED = parseOklch('oklch(0.72 0.015 140)')!;
  const GE_DARK_ACTION = parseOklch('oklch(0.82 0.13 160)')!;
  const GE_DARK_RING = parseOklch('oklch(0.87 0.1 160)')!;

  const cases: Array<[string, Oklch, Oklch, number]> = [
    ['body text', GE_DARK_FG, GE_DARK_BG, AA_TEXT],
    ['supporting text', GE_DARK_MUTED, GE_DARK_BG, AA_TEXT],
    ['retry button label', GE_DARK_BG, GE_DARK_ACTION, AA_TEXT],
    ['focus ring', GE_DARK_RING, GE_DARK_BG, 3],
  ];

  it.each(cases)('%s', (_label, fg, bg, min) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(min);
  });

  it('the values measured here are the values the file ships', () => {
    const source = readFileSync(join(SRC, 'app/global-error.tsx'), 'utf8');
    for (const literal of [
      'oklch(0.16 0.028 168)',
      'oklch(0.955 0.01 120)',
      'oklch(0.72 0.015 140)',
      'oklch(0.82 0.13 160)',
      'oklch(0.87 0.1 160)',
    ]) {
      expect(source, `global-error.tsx no longer contains ${literal} — remeasure`).toContain(
        literal,
      );
    }
  });
});

describe('the raw status ramp is not viable as text — which is why the tokens exist', () => {
  // If either of these ever passes, the ramp has moved and
  // `--success-text` / `--danger-text` may be redundant. Until then they are a
  // standing reason not to "simplify" by pointing text back at the raw token.
  it('success at ramp lightness fails AA on the page', () => {
    expect(contrastRatio(parseOklch('oklch(0.62 0.13 155)')!, t['sand-50'])).toBeLessThan(AA_TEXT);
  });

  it('danger at ramp lightness fails AA on Layl', () => {
    expect(contrastRatio(parseOklch('oklch(0.58 0.17 27)')!, t['emerald-950'])).toBeLessThan(
      AA_TEXT,
    );
  });
});

/**
 * The surfaces added by the premium pass: `surface-ink` (deep-emerald bands —
 * interior page heroes, CTA bands, the footer) and `surface-tint` (the emerald
 * wash for alternating sections).
 *
 * `surface-ink` remaps the semantic layer inside itself, so every token a
 * primitive reads there is measured here against every ground it can land on:
 * the flat ink, the raised ink a card sits on, and — the hard case — the
 * `--ink-glow` crown of the gradient, which is its lightest point. Both themes,
 * because Layl deepens the ink rather than reusing the light values.
 *
 * Same discipline as the global-error block: literals are measured here, and
 * the last test fails if globals.css stops shipping them.
 */
describe('ink and tint surfaces meet WCAG AA in both themes', () => {
  const INK = {
    light: {
      ink: parseOklch('oklch(0.235 0.05 168)')!,
      deep: parseOklch('oklch(0.2 0.045 168)')!,
      glow: parseOklch('oklch(0.33 0.07 166)')!,
      raised: parseOklch('oklch(0.29 0.05 167)')!,
    },
    layl: {
      ink: parseOklch('oklch(0.175 0.035 168)')!,
      deep: parseOklch('oklch(0.15 0.03 168)')!,
      glow: parseOklch('oklch(0.27 0.06 166)')!,
      raised: parseOklch('oklch(0.235 0.04 167)')!,
    },
  };
  const INK_FG = parseOklch('oklch(0.97 0.012 110)')!;
  const INK_SUBTLE = parseOklch('oklch(0.88 0.022 150)')!;
  const INK_MUTED = parseOklch('oklch(0.8 0.03 155)')!;
  const INK_SUCCESS = parseOklch('oklch(0.7 0.13 155)')!;
  // Not Layl's 0.72: on the light theme's ink glow that measured 4.42:1.
  const INK_DANGER = parseOklch('oklch(0.76 0.15 27)')!;
  const INK_PRIMARY_SUBTLE = parseOklch('oklch(0.32 0.055 167)')!;
  const INK_ACCENT_SUBTLE = parseOklch('oklch(0.32 0.05 82)')!;
  const TINT_LIGHT = parseOklch('oklch(0.965 0.02 160)')!;
  const TINT_LAYL = parseOklch('oklch(0.26 0.04 166)')!;

  const textOnInk: Array<[string, Oklch]> = [
    ['foreground', INK_FG],
    ['subtle-foreground', INK_SUBTLE],
    ['muted-foreground', INK_MUTED],
    // type-overline and every gold label read --accent-text, gold-300 here.
    ['accent-text (gold-300)', t['gold-300']],
    // text-gradient-gold runs gold-200 → gold-400; each stop must pass alone.
    ['gold display gradient stop gold-200', t['gold-200']],
    ['gold display gradient stop gold-400', t['gold-400']],
    ['primary as text (emerald-400)', t['emerald-400']],
    ['success-text', INK_SUCCESS],
    ['danger-text', INK_DANGER],
  ];

  for (const [theme, ground] of Object.entries(INK)) {
    const grounds: Array<[string, Oklch]> = [
      ['ink', ground.ink],
      ['deep ink', ground.deep],
      ['the glow (lightest point)', ground.glow],
      ['a raised card on ink', ground.raised],
    ];
    const cases = grounds.flatMap(([gName, bg]) =>
      textOnInk.map(([fName, fg]) => [`${theme}: ${fName} on ${gName}`, fg, bg] as const),
    );
    it.each(cases)('%s', (_label, fg, bg) => {
      expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_TEXT);
    });

    it(`${theme}: the focus ring (emerald-300) is discernible on every ink ground`, () => {
      for (const [, bg] of grounds) {
        expect(contrastRatio(t['emerald-300'], bg)).toBeGreaterThanOrEqual(3);
      }
    });
  }

  it.each([
    ['primary button on ink (emerald-950 on emerald-400)', t['emerald-950'], t['emerald-400']],
    [
      'primary button hover on ink (emerald-950 on emerald-300)',
      t['emerald-950'],
      t['emerald-300'],
    ],
    ['gold CTA on ink (emerald-950 on gold-500)', t['emerald-950'], t['gold-500']],
    ['primary badge on ink (emerald-200 on primary-subtle)', t['emerald-200'], INK_PRIMARY_SUBTLE],
    ['gold badge on ink (gold-200 on accent-subtle)', t['gold-200'], INK_ACCENT_SUBTLE],
  ] as const)('%s', (_label, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each([
    ['light tint: foreground', t['sand-900'], TINT_LIGHT],
    ['light tint: subtle-foreground', t['sand-700'], TINT_LIGHT],
    ['light tint: muted-foreground', t['sand-600'], TINT_LIGHT],
    ['light tint: overline (gold-700)', t['gold-700'], TINT_LIGHT],
    ['light tint: primary-subtle-foreground', t['emerald-800'], TINT_LIGHT],
    ['light tint: success-text', SUCCESS_TEXT, TINT_LIGHT],
    ['light tint: danger-text', DANGER_TEXT, TINT_LIGHT],
    ['Layl tint: foreground', LAYL_FOREGROUND, TINT_LAYL],
    ['Layl tint: muted-foreground', LAYL_MUTED, TINT_LAYL],
    ['Layl tint: overline (gold-300)', t['gold-300'], TINT_LAYL],
    ['Layl tint: success-text', LAYL_SUCCESS_TEXT, TINT_LAYL],
    ['Layl tint: danger-text', LAYL_DANGER_TEXT, TINT_LAYL],
  ] as const)('%s', (_label, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('the focus ring is discernible on the tint in both themes', () => {
    expect(contrastRatio(t['emerald-600'], TINT_LIGHT)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(t['emerald-300'], TINT_LAYL)).toBeGreaterThanOrEqual(3);
  });

  it('the values measured here are the values globals.css ships', () => {
    for (const literal of [
      '--ink: oklch(0.235 0.05 168)',
      '--ink-deep: oklch(0.2 0.045 168)',
      '--ink-glow: oklch(0.33 0.07 166)',
      '--ink-raised: oklch(0.29 0.05 167)',
      '--ink: oklch(0.175 0.035 168)',
      '--ink-deep: oklch(0.15 0.03 168)',
      '--ink-glow: oklch(0.27 0.06 166)',
      '--ink-raised: oklch(0.235 0.04 167)',
      '--ink-foreground: oklch(0.97 0.012 110)',
      '--ink-subtle-foreground: oklch(0.88 0.022 150)',
      '--ink-muted-foreground: oklch(0.8 0.03 155)',
      '--primary-subtle: oklch(0.32 0.055 167)',
      '--tint: oklch(0.965 0.02 160)',
      '--tint: oklch(0.26 0.04 166)',
    ]) {
      expect(CSS, `globals.css no longer contains "${literal}" — remeasure`).toContain(literal);
    }
  });

  it('surface-ink remaps the ring and the accent text, not just the background', () => {
    const block = /@utility surface-ink\s*\{([\s\S]*?)\n\}/.exec(CSS)?.[1] ?? '';
    expect(block).toMatch(/--focus-ring:\s*var\(--color-emerald-300\)/);
    expect(block).toMatch(/--accent-text:\s*var\(--color-gold-300\)/);
    expect(block).toMatch(/--muted-foreground:\s*var\(--ink-muted-foreground\)/);
    expect(block).toMatch(/--primary-foreground:\s*var\(--color-emerald-950\)/);
    expect(block).toMatch(/--danger-text:\s*oklch\(0\.76 0\.15 27\)/);
    expect(block).toMatch(/--success-text:\s*oklch\(0\.7 0\.13 155\)/);
  });
});

describe('banned combinations stay banned', () => {
  it('white on gold-600 fails AA — this is why the gold CTA uses dark ink', () => {
    expect(contrastRatio(WHITE, t['gold-600'])).toBeLessThan(AA_TEXT);
  });

  it('gold-500 is never viable as text on ivory', () => {
    expect(contrastRatio(t['gold-500'], t['sand-50'])).toBeLessThan(AA_TEXT);
  });
});
