/**
 * OKLCH → sRGB → WCAG contrast.
 *
 * We author every colour in OKLCH, but WCAG 2.x contrast is defined on sRGB
 * relative luminance, so a token file cannot be checked without this conversion.
 * Written out rather than pulled from a dependency: it is 30 lines, it runs in
 * a test, and a colour-science package is a poor thing to trust blindly for an
 * accessibility gate.
 */

export type Oklch = { l: number; c: number; h: number };

const OKLCH_RE = /oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)/i;

export function parseOklch(value: string): Oklch | null {
  const m = OKLCH_RE.exec(value);
  if (!m) return null;
  return { l: Number(m[1]), c: Number(m[2]), h: Number(m[3]) };
}

/** OKLCH → linear-light sRGB (unclamped; out-of-gamut values are clipped after). */
export function oklchToLinearSrgb({ l: L, c, h }: Oklch): [number, number, number] {
  const hRad = (h * Math.PI) / 180;
  const a = c * Math.cos(hRad);
  const b = c * Math.sin(hRad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const lc = l_ ** 3;
  const mc = m_ ** 3;
  const sc = s_ ** 3;

  return [
    4.0767416621 * lc - 3.3077115913 * mc + 0.2309699292 * sc,
    -1.2684380046 * lc + 2.6097574011 * mc - 0.3413193965 * sc,
    -0.0041960863 * lc - 0.7034186147 * mc + 1.707614701 * sc,
  ];
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

const IN_GAMUT_EPSILON = 1e-5;

const inSrgbGamut = (rgb: number[]) =>
  rgb.every((v) => v >= -IN_GAMUT_EPSILON && v <= 1 + IN_GAMUT_EPSILON);

/**
 * OKLCH → `#rrggbb`.
 *
 * Needed because `next/og` renders through Satori, which has no CSS custom
 * properties and no OKLCH support — an Open Graph card cannot read the token
 * file the way a component can. Converting here rather than hand-picking hexes
 * means the share cards are the *same* colours as the product, and
 * `tests/unit/og-theme.test.ts` fails if the OKLCH literals they name ever drift
 * from `globals.css`.
 *
 * **Out-of-gamut colours are gamut-mapped by reducing chroma, not by clipping
 * each channel.** This matters and it is not pedantry: `--color-emerald-950`
 * (`oklch(0.215 0.042 168)`) sits just outside sRGB, and naive clipping drives
 * red to zero and yields `#011f16` — a visibly bluer, deader green than the
 * `#0d1f1a` a browser shows. Clipping shifts hue; holding L and h while giving up
 * chroma keeps the colour recognisable, which is what CSS Color 4 specifies and
 * what every browser actually does.
 *
 * Deliberately separate from `relativeLuminance`, which keeps its own clamp: the
 * contrast gate's numbers are load-bearing and must not move because of a change
 * made for share cards.
 */
export function oklchToHex(color: Oklch): string {
  let rgb = oklchToLinearSrgb(color);

  if (!inSrgbGamut(rgb)) {
    // Binary search on chroma. 20 iterations resolves it to ~1e-6, far finer
    // than 8-bit output can express.
    let lo = 0;
    let hi = color.c;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      if (inSrgbGamut(oklchToLinearSrgb({ ...color, c: mid }))) lo = mid;
      else hi = mid;
    }
    rgb = oklchToLinearSrgb({ ...color, c: lo });
  }

  const channels = rgb.map((v) => {
    const linear = clamp01(v);
    // sRGB transfer function (IEC 61966-2-1).
    const encoded = linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055;
    return Math.round(clamp01(encoded) * 255);
  });

  return `#${channels.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/** `oklchToHex` from the string form used in the token file. Throws on a typo. */
export function oklchStringToHex(value: string): string {
  const parsed = parseOklch(value);
  if (!parsed) throw new Error(`Not an OKLCH colour: "${value}"`);
  return oklchToHex(parsed);
}

/** WCAG 2.x relative luminance. */
export function relativeLuminance(color: Oklch): number {
  const [r, g, b] = oklchToLinearSrgb(color).map(clamp01);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio, 1–21. Order of arguments does not matter. */
export function contrastRatio(a: Oklch, b: Oklch): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export function contrastFromStrings(a: string, b: string): number {
  const ca = parseOklch(a);
  const cb = parseOklch(b);
  if (!ca || !cb) throw new Error(`Could not parse OKLCH pair: "${a}" / "${b}"`);
  return contrastRatio(ca, cb);
}
