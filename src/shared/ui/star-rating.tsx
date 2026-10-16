import { Star } from 'lucide-react';

import { cn } from '@/lib/utils/cn';

type StarRatingProps = {
  /** Whole stars to draw, 1–5. */
  value: number;
  /** Tailwind size utility for each star. */
  starClassName?: string;
  className?: string;
};

/**
 * A row of filled stars with an accessible name.
 *
 * The name is real, visually-hidden **text**, not an `aria-label`. Neither a
 * `<div>` nor a `<span>` has a role that supports an accessible name, so ARIA
 * forbids labelling one and the label is discarded — which, with `aria-hidden`
 * on every star icon, left the rating announcing as nothing at all. That exact
 * bug existed independently in two places (testimonials and profile reviews),
 * which is why the pattern lives here now rather than being inlined a third
 * time. Caught by axe (`aria-prohibited-attr`).
 */
export function StarRating({ value, starClassName = 'size-3.5', className }: StarRatingProps) {
  const stars = Math.max(0, Math.min(5, Math.round(value)));

  return (
    <span className={cn('flex items-center gap-0.5', className)}>
      <span className="sr-only">Rated {stars} out of 5</span>
      {Array.from({ length: stars }, (_, i) => (
        <Star
          key={i}
          className={cn('fill-[var(--color-gold-500)] text-[var(--color-gold-600)]', starClassName)}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}
