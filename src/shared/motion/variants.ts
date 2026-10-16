import type { Transition, Variants } from 'motion/react';

/**
 * The motion vocabulary. Every animated surface in Noor draws from this file so
 * that easing and duration are consistent across ~40 surfaces, and so there is
 * exactly one place to change the feel of the product (docs/05 D11).
 *
 * Keep in sync with the --ease-* and --duration-* tokens in globals.css.
 *
 * ── The language, in one table ──────────────────────────────────────────────
 *
 * One easing family (`ease.out` = `--ease-out-expressive`, a long settle), one
 * duration scale (fast 180 · base 320 · slow 550 · reveal 700 ms). Enter is
 * rise + fade; exit is fade only; emphasis never scales past 1.02.
 *
 * | Intent                 | Use                                   | Kind            |
 * | ---------------------- | ------------------------------------- | --------------- |
 * | Hero / page entrance   | `<Enter step={n}>` · `enter-fade-up`  | CSS, server-safe |
 * | Hero headline (LCP)    | `<Enter lcp>` · `enter-rise`          | CSS, transform only |
 * | Scroll reveal, simple  | `reveal-on-scroll` class              | CSS scroll-driven; no JS |
 * | Scroll reveal, ordered | `<Reveal>` (variants below)           | client          |
 * | List / grid cascade    | `<Stagger>` (≤ 8 items staggered)     | client          |
 * | Card hover             | `lift` / `lift-gold` (Card `interactive`) | CSS         |
 * | Button hover / press   | built into `<Button>` (sheen, depth, scale 0.97) | CSS  |
 * | Other press targets    | `press`                               | CSS             |
 * | Nav / footer links     | `link-underline` (gold, from centre)  | CSS             |
 * | Statistics             | `<CountUp>`                           | client          |
 * | Section break          | `<SweepRule>` (gold rule opening)     | client          |
 * | Ornament drawing in    | `<DrawnPaths>`                        | client          |
 * | Ornament depth         | `<Parallax>`, `<FloatingGlyphs>`      | client, ornament only |
 * | Loading                | `<Skeleton>` (shimmer)                | CSS             |
 *
 * Prefer the CSS row whenever one exists: it keeps the caller a server
 * component, and it cannot leave content hidden behind a hydration that has
 * not happened (`AGENTS.md § Verifying UI`). Every CSS utility has its own
 * `prefers-reduced-motion` branch; every client primitive calls
 * `usePrefersReducedMotion()` (hydration-safe; see use-reduced-motion.ts) and
 * renders a plain, fully visible element instead.
 */
export const ease = {
  /** Primary. Expressive settle — content arriving with weight. */
  out: [0.16, 1, 0.3, 1],
  inOut: [0.65, 0, 0.35, 1],
  soft: [0.25, 0.46, 0.45, 0.94],
  /** Ornament being drawn. Slow off the mark, so a line reads as ink rather
   *  than as a glitch. Mirrors --ease-draw. */
  draw: [0.32, 0, 0.24, 1],
} as const;

export const duration = {
  fast: 0.18,
  base: 0.32,
  slow: 0.55,
  reveal: 0.7,
} as const;

export const transition = {
  base: { duration: duration.base, ease: ease.out },
  fast: { duration: duration.fast, ease: ease.out },
  reveal: { duration: duration.reveal, ease: ease.out },
} satisfies Record<string, Transition>;

/** Enter = rise + fade (content arriving). Exit = fade only. */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: transition.reveal },
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: transition.base },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  visible: { opacity: 1, scale: 1, transition: transition.base },
};

/**
 * Transform only — no opacity. For anything above the fold.
 *
 * An element at `opacity: 0` is not considered painted, so fading in the hero
 * headline defers Largest Contentful Paint by the whole animation duration. A
 * translate keeps the text painted at first frame and still gives the content
 * a sense of arriving, so we get the motion without paying for it in LCP.
 */
export const rise: Variants = {
  hidden: { y: 14 },
  visible: { y: 0, transition: transition.reveal },
};

export const slideInStart: Variants = {
  hidden: { opacity: 0, x: -24 },
  visible: { opacity: 1, x: 0, transition: transition.reveal },
};

/**
 * Stagger is capped at 8 children by the <Stagger> component: beyond that the
 * cascade reads as lag rather than choreography.
 */
export function staggerContainer(stagger = 0.06, delayChildren = 0): Variants {
  return {
    hidden: {},
    visible: { transition: { staggerChildren: stagger, delayChildren } },
  };
}

/**
 * Hover and press, for the rare surface that is already a motion component.
 * Everything else uses the CSS `lift` / `press` utilities, which are the same
 * numbers — keep them in step.
 */
export const hoverLift = { y: -4, transition: transition.base } as const;
export const tapPress = { scale: 0.97, transition: transition.fast } as const;

/** Ambient float for decorative geometry. Never applied to content. */
export const float = {
  animate: { y: [0, -12, 0] },
  transition: { duration: 9, repeat: Infinity, ease: ease.soft },
} as const;

/**
 * An outline drawing itself in.
 *
 * Pair with `pathLength={1}` on the <path>: that normalises the geometry so the
 * variant works on any path without measuring one. Without it we would need
 * `getTotalLength()`, which is a layout read in an effect — and an effect
 * cannot run for a root whose hydration has not completed.
 *
 * The opacity step is deliberately near-instant. It exists only to stop a
 * zero-length path showing a stray dot at the start; it is not a fade.
 */
export const draw: Variants = {
  hidden: { pathLength: 0, opacity: 0 },
  visible: {
    pathLength: 1,
    opacity: 1,
    transition: {
      pathLength: { duration: 1.1, ease: ease.draw },
      opacity: { duration: 0.12 },
    },
  },
};

/**
 * A rule opening from its centre. Transform only.
 * Set `transformOrigin: 'center'` at the call site.
 */
export const sweep: Variants = {
  hidden: { scaleX: 0 },
  visible: { scaleX: 1, transition: { duration: duration.slow, ease: ease.out } },
};

/**
 * Ornament arriving. Slower and softer than content, because ground should
 * settle after the thing standing on it, not before.
 */
export const bloom: Variants = {
  hidden: { opacity: 0, scale: 0.92 },
  visible: { opacity: 1, scale: 1, transition: { duration: 0.9, ease: ease.out } },
};

/** Ambient rotation for a khatim. Decorative geometry only. */
export const spin = {
  animate: { rotate: 360 },
  transition: { duration: 48, repeat: Infinity, ease: 'linear' },
} as const;
