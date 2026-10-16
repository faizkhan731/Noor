/**
 * Arch silhouettes, in one place.
 *
 * These are mirrored from the `arch-*` utilities in globals.css. Kept out of
 * arch.tsx so that everything tracing an arch — the `<Arch bordered>` outline,
 * `<MihrabFrame>`, the draw-on-scroll motion — works from the same `d` string.
 * Two definitions that disagreed would show as a hairline offset.
 *
 * Note the asymmetry between the two exports, because it is the thing a future
 * reader will get wrong:
 *
 *   ARCH_PATHS  — has a matching `@utility arch-*` mask in globals.css, so these
 *                 can *clip content*. `<Arch variant>` accepts only these keys.
 *   FRAME_PATHS — stroke-only silhouettes with no mask utility. They can be
 *                 drawn behind content but can never clip it. Adding a key here
 *                 does NOT make it available to `<Arch>`.
 *
 * If you add a mask utility for one of the FRAME_PATHS, move it up and add it
 * to SHAPES in arch.tsx; do not widen `<Arch>` to the union.
 */
export const ARCH_VIEWBOX = '0 0 100 140';

export const ARCH_PATHS = {
  /** Mihrab — the prayer niche. A true point where two arcs meet at a corner. */
  pointed: 'M0,140 L0,55 Q0,10 50,0 Q100,10 100,55 L100,140 Z',
  /** Onion / ogee — a reversed curve near the apex. Mughal and late Persian. */
  ogee: 'M0,140 L0,70 C0,30 32,26 50,0 C68,26 100,30 100,70 L100,140 Z',
  /** Horseshoe — Andalusi. Springs wider than its opening before it closes. */
  horseshoe: 'M20,140 L20,64 C-2,6 102,6 80,64 L80,140 Z',
} as const;

export const FRAME_PATHS = {
  /** A deeper niche than `pointed`: taller springing, tighter apex. Reads as
   *  architecture rather than as a frame around a small object. */
  mihrab: 'M4,140 L4,62 C4,26 24,4 50,0 C76,4 96,26 96,62 L96,140 Z',
  /** Keel / lancet — the Fatimid profile. Straight flanks into a sharp apex. */
  keel: 'M6,140 L6,74 C6,44 26,20 50,0 C74,20 94,44 94,74 L94,140 Z',
} as const;

export type ArchPathKey = keyof typeof ARCH_PATHS;
export type FramePathKey = keyof typeof FRAME_PATHS;

/** Every silhouette that can be *stroked*. Not every one can be masked. */
export const ALL_ARCH_PATHS = { ...ARCH_PATHS, ...FRAME_PATHS } as const;
export type AnyArchKey = keyof typeof ALL_ARCH_PATHS;

/**
 * A concentric arch inset toward the centre — the inner order of a real niche,
 * which is never a single line. Derived by scaling about the viewBox centre so
 * one authored path yields both orders and they cannot drift apart.
 */
export function innerArchTransform(inset: number): string {
  const k = 1 - inset;
  return `translate(${(50 * inset).toFixed(2)} ${(70 * inset).toFixed(2)}) scale(${k.toFixed(3)})`;
}
