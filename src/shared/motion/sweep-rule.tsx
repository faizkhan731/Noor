'use client';

import { motion } from 'motion/react';

import { cn } from '@/lib/utils/cn';
import { GoldRule } from '@/shared/islamic/gold-rule';
import { sweep } from './variants';
import { usePrefersReducedMotion } from './use-reduced-motion';

type SweepRuleProps = {
  /** Centre diamond — for section breaks rather than inline rules. */
  diamond?: boolean;
  className?: string;
};

/**
 * A <GoldRule> that opens from its centre when scrolled into view.
 *
 * A separate component rather than an `animate` prop on `GoldRule`, because
 * `GoldRule` is imported by roughly fifteen server components — the section
 * header, the page header, the footer, the trust strip, the profile sections.
 * Marking that file `'use client'` would put a client chunk on nearly every
 * route to animate the handful of rules that want it. Only the call sites that
 * ask should pay.
 */
export function SweepRule({ diamond = false, className }: SweepRuleProps) {
  const reduced = usePrefersReducedMotion();

  if (reduced) {
    return <GoldRule diamond={diamond} className={className} />;
  }

  /* The className lands on the wrapper, not on the rule inside it. The wrapper
     is what gets scaled, so a width constraint has to sit there — putting it on
     the rule would leave a full-width box sweeping open around a short rule. */
  return (
    <motion.div
      variants={sweep}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.6 }}
      style={{ transformOrigin: 'center' }}
      className={cn('w-full', className)}
    >
      <GoldRule diamond={diamond} />
    </motion.div>
  );
}
