'use client';

import { animate, useInView } from 'motion/react';
import { useEffect, useRef, useState } from 'react';

import { usePrefersReducedMotion } from './use-reduced-motion';

type CountUpProps = {
  to: number;
  /** Rendered before the number, e.g. "₹". */
  prefix?: string;
  /** Rendered after, e.g. "+" or "★". */
  suffix?: string;
  decimals?: number;
  durationSec?: number;
  className?: string;
};

/**
 * Animated statistic. Counts once, on first intersection — re-running it on every
 * scroll-back would be noise rather than delight.
 *
 * The formatted final value is always present in the DOM for assistive tech, so a
 * screen reader announces "2,431" and not a stream of ticking digits.
 *
 * That value is real, visually-hidden **text**, not an `aria-label`. A `<span>`
 * has no role that supports an accessible name, so ARIA forbids labelling one —
 * and the label is simply dropped. Combined with `aria-hidden` on the visible
 * digits, that left every statistic on the home page announcing its caption with
 * no number at all. Caught by axe (`aria-prohibited-attr`).
 */
export function CountUp({
  to,
  prefix = '',
  suffix = '',
  decimals = 0,
  durationSec = 1.6,
  className,
}: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const reduced = usePrefersReducedMotion();
  // Always 0 at first: seeding this from the preference made the hydration
  // render print the final number where the server printed 0, and React threw
  // the whole tree away. The reduced case is derived below instead.
  const [value, setValue] = useState(0);
  const shown = reduced ? to : value;

  const format = (n: number) =>
    n.toLocaleString('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });

  useEffect(() => {
    if (!inView || reduced) return;
    const controls = animate(0, to, {
      duration: durationSec,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setValue(latest),
    });
    return () => controls.stop();
  }, [inView, reduced, to, durationSec]);

  return (
    <span ref={ref} className={className} data-tabular>
      <span className="sr-only">{`${prefix}${format(to)}${suffix}`}</span>
      <span aria-hidden="true">
        {prefix}
        {format(shown)}
        {suffix}
      </span>
    </span>
  );
}
