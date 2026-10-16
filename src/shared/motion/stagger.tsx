'use client';

import { motion } from 'motion/react';
import { Children, type ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';
import { fadeUp, scaleIn, staggerContainer } from './variants';
import { usePrefersReducedMotion } from './use-reduced-motion';

/** Beyond this many children a cascade reads as lag, not choreography. */
const MAX_STAGGERED = 8;

type StaggerProps = {
  children: ReactNode;
  className?: string;
  /** Seconds between children. */
  gap?: number;
  delay?: number;
  /**
   * Classes for the wrapper each child is placed in. In a grid of cards this is
   * usually `h-full` (or `h-full [&>*]:h-full`), so equal-height rows survive
   * the extra element.
   */
  itemClassName?: string;
  /** `fade-up` is the house entrance; `scale` suits tiles and badges. */
  variant?: 'fade-up' | 'scale';
  /** The list element. Pair `as="ul"` with `itemAs="li"` to keep list semantics. */
  as?: 'div' | 'ul' | 'ol';
  itemAs?: 'div' | 'li';
};

/**
 * Staggered entrance for a list of siblings. Children past MAX_STAGGERED appear
 * with the last staggered item rather than trailing further behind.
 */
export function Stagger({
  children,
  className,
  gap = 0.06,
  delay = 0,
  itemClassName,
  variant = 'fade-up',
  as = 'div',
  itemAs = 'div',
}: StaggerProps) {
  const reduced = usePrefersReducedMotion();
  const items = Children.toArray(children);
  const List = motion[as];
  const Item = motion[itemAs];
  const itemVariants = variant === 'scale' ? scaleIn : fadeUp;

  /* The reduced branch keeps the same wrappers, so the grid geometry — and any
     `itemClassName` the caller relies on — is identical with motion off. */
  if (reduced) {
    const StaticList = as;
    const StaticItem = itemAs;
    return (
      <StaticList className={className}>
        {items.map((child, i) => (
          <StaticItem key={i} className={itemClassName}>
            {child}
          </StaticItem>
        ))}
      </StaticList>
    );
  }

  return (
    <List
      className={cn(className)}
      variants={staggerContainer(gap, delay)}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.1, margin: '0px 0px -60px 0px' }}
    >
      {items.map((child, i) => (
        <Item
          key={i}
          className={itemClassName}
          variants={itemVariants}
          custom={Math.min(i, MAX_STAGGERED)}
          transition={{ delay: Math.min(i, MAX_STAGGERED) * gap }}
        >
          {child}
        </Item>
      ))}
    </List>
  );
}
