/**
 * The compass-and-straightedge kit.
 *
 * Every generator here is a pure function of its arguments and rounds to two
 * decimals. That is not tidiness: Cache Components prerenders these components,
 * and `Math.random()` / `Date.now()` are rejected outright during prerender. A
 * motif that needs variety gets it from its index, never from entropy.
 *
 * Angles run clockwise from twelve o'clock (−π/2), which is the orientation an
 * eight-fold khatim is drawn in.
 */

/** Points of a regular star polygon, as an SVG `points` string. */
export function starPoints(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  points = 8,
  rotation = 0,
): string {
  const step = Math.PI / points;
  const coords: string[] = [];
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = i * step - Math.PI / 2 + rotation;
    coords.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return coords.join(' ');
}

/** Vertices of a regular polygon, as an SVG `points` string. */
export function regularPolygon(
  cx: number,
  cy: number,
  r: number,
  sides: number,
  rotation = 0,
): string {
  const coords: string[] = [];
  for (let i = 0; i < sides; i += 1) {
    const a = (i * 2 * Math.PI) / sides - Math.PI / 2 + rotation;
    coords.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return coords.join(' ');
}

/**
 * `count` evenly spaced SVG rotate() transforms about (cx, cy).
 *
 * Radial repetition is delegated to SVG rather than recomputed per copy: one
 * authored path, N transforms. It keeps the generators short, and it means a
 * motif's symmetry order is a number rather than a loop body.
 */
export function rotations(count: number, cx: number, cy: number): string[] {
  return Array.from(
    { length: count },
    (_, i) => `rotate(${((i * 360) / count).toFixed(2)} ${cx} ${cy})`,
  );
}

/**
 * One islimi leaf: out from the centre along a spine, bellied to one side, back
 * to a point. Two quadratics rather than an arc, because the vegetal idiom
 * wants asymmetric shoulders — an arc reads as a petal on a daisy.
 *
 * `spread` is the belly, as a fraction of `r`.
 */
export function petal(cx: number, cy: number, r: number, spread = 0.34): string {
  const tipY = cy - r;
  const belly = r * spread;
  const waist = cy - r * 0.45;
  return [
    `M${cx.toFixed(2)},${cy.toFixed(2)}`,
    `Q${(cx + belly).toFixed(2)},${waist.toFixed(2)} ${cx.toFixed(2)},${tipY.toFixed(2)}`,
    `Q${(cx - belly * 0.6).toFixed(2)},${waist.toFixed(2)} ${cx.toFixed(2)},${cy.toFixed(2)}`,
    'Z',
  ].join(' ');
}

/**
 * A straight strap segment with rounded ends, for interlace bands.
 *
 * Returned as a path rather than a <rect rx> so it can be stroked twice — once
 * fat in the seam colour, once thin in the ink — which is how strapwork gets
 * its over/under illusion without any masking.
 */
export function strap(x1: number, y1: number, x2: number, y2: number): string {
  return `M${x1.toFixed(2)},${y1.toFixed(2)} L${x2.toFixed(2)},${y2.toFixed(2)}`;
}
