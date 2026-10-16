'use client';

import { motion } from 'motion/react';

import { cn } from '@/lib/utils/cn';
import { usePrefersReducedMotion } from './use-reduced-motion';

/**
 * Deterministic placements — Math.random would break prerendering.
 *
 * `spin` marks the two largest glyphs, which are the only ones big enough for a
 * rotation to read as anything but jitter. The periods are deliberately long
 * and mutually prime-ish so the four never fall into visible lockstep.
 */
const GLYPHS = [
  { top: '14%', left: '6%', size: 84, delay: 0, duration: 9, rotate: 12, spin: 74 },
  { top: '62%', left: '11%', size: 52, delay: 1.4, duration: 11, rotate: -8, spin: 0 },
  { top: '22%', left: '84%', size: 108, delay: 0.7, duration: 10, rotate: 22, spin: 61 },
  { top: '70%', left: '78%', size: 64, delay: 2.1, duration: 12, rotate: -16, spin: 0 },
];

function Khatim({ size }: { size: number }) {
  // Two squares in rotation — the eight-fold khatim, drawn as one polygon.
  const pts: string[] = [];
  for (let i = 0; i < 16; i += 1) {
    const r = i % 2 === 0 ? 50 : 21;
    const a = (i * Math.PI) / 8 - Math.PI / 2;
    pts.push(`${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`);
  }
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <polygon
        points={pts.join(' ')}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="50" cy="50" r="12" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

/**
 * Ambient geometry drifting behind the hero. Decorative, so it is hidden from
 * assistive tech and stops entirely under `prefers-reduced-motion` — a
 * perpetual loop is the single most disabling animation for vestibular
 * sensitivity, so it does not degrade to "slower", it degrades to "still".
 */
export function FloatingGlyphs({ className }: { className?: string }) {
  const reduced = usePrefersReducedMotion();

  return (
    <div
      aria-hidden="true"
      data-decorative
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden text-primary/20',
        className,
      )}
    >
      {GLYPHS.map((g, i) => (
        <motion.div
          key={i}
          className="absolute"
          style={{ top: g.top, left: g.left, rotate: g.rotate }}
          animate={
            reduced
              ? undefined
              : g.spin
                ? { y: [0, -14, 0], rotate: [g.rotate, g.rotate + 360] }
                : { y: [0, -14, 0] }
          }
          transition={
            reduced
              ? undefined
              : {
                  y: {
                    duration: g.duration,
                    delay: g.delay,
                    repeat: Infinity,
                    ease: [0.25, 0.46, 0.45, 0.94],
                  },
                  rotate: { duration: g.spin, repeat: Infinity, ease: 'linear' },
                }
          }
        >
          <Khatim size={g.size} />
        </motion.div>
      ))}
    </div>
  );
}
