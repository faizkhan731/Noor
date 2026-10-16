'use client';

import { motion, useScroll, useTransform } from 'motion/react';
import { useRef, type ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';
import { usePrefersReducedMotion } from './use-reduced-motion';

type ParallaxProps = {
  children: ReactNode;
  /**
   * How far the layer drifts over the scroll of its container, as a fraction of
   * the container's height. Capped at 0.3 — beyond that the ground detaches
   * from the content and reads as a rendering fault rather than as depth.
   */
  depth?: number;
  className?: string;
};

/**
 * Scroll-linked drift for a decorative plane.
 *
 * **Wrap ornament only, never the text column.** A transformed ancestor
 * promotes its subtree into its own compositing layer, and doing that to the
 * hero headline can defer the paint that Largest Contentful Paint measures.
 * The pattern, the floating glyphs and the calligraphy are all siblings of the
 * content for exactly this reason.
 *
 * Under reduced motion this renders a plain `<div>` — no scroll subscription,
 * no drift. That is why the drifting half lives in its own component: hooks
 * cannot be called conditionally, so the only way to stop subscribing is to
 * stop mounting the thing that subscribes.
 *
 * `usePrefersReducedMotion` returns the server value (false) for the hydration
 * render, so the motion layer renders for that first commit and is then
 * swapped for the plain `<div>`, which mounts fresh. With reduce set, the
 * ornament never drifts: it degrades to still, not to slower.
 */
export function Parallax({ children, depth = 0.12, className }: ParallaxProps) {
  const reduced = usePrefersReducedMotion();

  if (reduced) {
    return <div className={cn(className)}>{children}</div>;
  }

  return (
    <ParallaxLayer depth={depth} className={className}>
      {children}
    </ParallaxLayer>
  );
}

function ParallaxLayer({ children, depth = 0.12, className }: ParallaxProps) {
  const ref = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start start', 'end start'],
  });
  const y = useTransform(scrollYProgress, [0, 1], ['0%', `${Math.min(depth, 0.3) * 100}%`]);

  return (
    <motion.div ref={ref} style={{ y }} className={cn(className)}>
      {children}
    </motion.div>
  );
}
