'use client';

import { motion } from 'motion/react';
import type { ElementType, ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';
import { fadeIn, fadeUp, rise, scaleIn, slideInStart } from './variants';
import { usePrefersReducedMotion } from './use-reduced-motion';

const VARIANTS = {
  'fade-up': fadeUp,
  fade: fadeIn,
  scale: scaleIn,
  slide: slideInStart,
  /** Above-the-fold: transform only, so LCP is not deferred. */
  rise,
} as const;

type RevealProps = {
  children: ReactNode;
  /** Which entrance to use. Defaults to the house style: rise + fade. */
  variant?: keyof typeof VARIANTS;
  /** Seconds. Prefer <Stagger> over hand-tuned delays on siblings. */
  delay?: number;
  className?: string;
  as?: ElementType;
};

/**
 * Scroll-reveal. The single implementation used everywhere, so that
 * `prefers-reduced-motion` is honoured by construction rather than by review
 * (docs/06 §6). When motion is reduced, children render immediately and fully
 * visible — never hidden, never faded, never animated.
 */
export function Reveal({
  children,
  variant = 'fade-up',
  delay = 0,
  className,
  as = 'div',
}: RevealProps) {
  const reduced = usePrefersReducedMotion();
  const MotionTag = motion[as as 'div'];

  if (reduced) {
    const Tag = as;
    return <Tag className={className}>{children}</Tag>;
  }

  return (
    <MotionTag
      className={cn(className)}
      variants={VARIANTS[variant]}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.15, margin: '0px 0px -80px 0px' }}
      transition={{ delay }}
    >
      {children}
    </MotionTag>
  );
}
