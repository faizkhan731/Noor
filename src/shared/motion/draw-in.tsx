'use client';

import { motion } from 'motion/react';

import { cn } from '@/lib/utils/cn';
import { draw } from './variants';
import { usePrefersReducedMotion } from './use-reduced-motion';

export type DrawnPath = {
  d: string;
  strokeWidth?: number;
  strokeOpacity?: number;
  transform?: string;
};

type DrawnPathsProps = {
  viewBox: string;
  paths: DrawnPath[];
  /** Seconds between successive paths, so an outline resolves rather than snaps. */
  gap?: number;
  /**
   * Seconds before the first path starts. Keep at or above 0.15 on an
   * above-the-fold ornament so the animation does not compete with hydration.
   */
  delay?: number;
  preserveAspectRatio?: string;
  /** Stroke colour. Defaults to the gold hairline used by every drawn frame. */
  stroke?: string;
  className?: string;
};

/**
 * Ornament outlines that draw themselves in when scrolled into view.
 *
 * Takes path *data* rather than children, which keeps `motion/react` — and the
 * client boundary it drags along — out of `shared/islamic/`. The islamic
 * primitives stay server components that render this as a leaf.
 *
 * Under reduced motion this returns a plain `<svg>` with plain `<path>`s at
 * full stroke: structurally the same markup, no motion wrapper at all. That is
 * the same shape `<Reveal>` uses, and it is why an unguarded animation cannot
 * ship by accident.
 */
export function DrawnPaths({
  viewBox,
  paths,
  gap = 0.14,
  delay = 0.15,
  preserveAspectRatio = 'none',
  stroke = 'var(--ornament-gold-line)',
  className,
}: DrawnPathsProps) {
  const reduced = usePrefersReducedMotion();

  const common = {
    'aria-hidden': true as const,
    'data-decorative': true,
    role: 'presentation',
    focusable: false as const,
    viewBox,
    preserveAspectRatio,
    className: cn('pointer-events-none h-full w-full select-none', className),
  };

  if (reduced) {
    return (
      <svg {...common}>
        {paths.map((p, i) => (
          <path
            key={i}
            d={p.d}
            transform={p.transform}
            fill="none"
            stroke={stroke}
            strokeWidth={p.strokeWidth ?? 1.5}
            strokeOpacity={p.strokeOpacity ?? 1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
    );
  }

  return (
    <svg {...common}>
      {paths.map((p, i) => (
        <motion.path
          key={i}
          d={p.d}
          transform={p.transform}
          fill="none"
          stroke={stroke}
          strokeWidth={p.strokeWidth ?? 1.5}
          strokeOpacity={p.strokeOpacity ?? 1}
          vectorEffect="non-scaling-stroke"
          pathLength={1}
          variants={draw}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2, margin: '0px 0px -60px 0px' }}
          transition={{ delay: delay + i * gap }}
        />
      ))}
    </svg>
  );
}
