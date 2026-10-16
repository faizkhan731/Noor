'use client';

import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

const getSnapshot = () => window.matchMedia(QUERY).matches;

/* The server cannot know the visitor's preference, so it renders the motion
   branch. Hydration must agree with that markup, or React reports a mismatch. */
const getServerSnapshot = () => false;

/**
 * `prefers-reduced-motion`, safe to branch the render tree on.
 *
 * Every client motion primitive in this folder uses this rather than
 * `useReducedMotion` from `motion/react`. That hook reads `matchMedia`
 * synchronously on the client's *first* render, which is the hydration render,
 * while the server rendered the motion branch. For a visitor who asked for less
 * motion, hydration then found a plain `<div>` where the server sent a
 * `motion.div` with `style="opacity:0;transform:…"`. React does not patch a
 * mismatched attribute, so that inline style survived on the plain element and
 * **every `<Reveal>` stayed invisible for reduced-motion users**, measured on
 * the /about CTA band. `<CountUp>` mismatched on text and made React throw away
 * the whole tree.
 *
 * `useSyncExternalStore` uses the server snapshot during hydration and then
 * re-renders with the real value. So the first client render matches the server,
 * and the very next commit swaps in the static branch. The static branch is a
 * different element type, so it mounts fresh, without the motion branch's
 * inline styles.
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
