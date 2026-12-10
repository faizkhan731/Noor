import { useId } from 'react';

import { cn } from '@/lib/utils/cn';

type TileBandProps = {
  /** Band height in px. The design uses 20; 16 is the slimmer footer-adjacent form. */
  height?: 16 | 20;
  className?: string;
};

/**
 * The signature tile band (ADR-013): a strip of Madinah green carrying gold
 * outlined square-and-rotated-square tiles. Sits at the top of public pages and
 * above the footer. Zone 1 ornament — nothing is ever set on it.
 *
 * Decorative, so `aria-hidden`. Colours are the raw ramp on purpose: the band is
 * green and gold in every context, and `surface-ink` remaps the semantic tokens,
 * which would turn it pale inside a dark band. Full-width, no negative inset, so
 * it cannot widen the page at 412px.
 */
export function TileBand({ height = 20, className }: TileBandProps) {
  const id = useId();
  const scale = height / 20;
  return (
    <svg
      aria-hidden="true"
      data-decorative
      width="100%"
      height={height}
      className={cn('block w-full', className)}
    >
      <defs>
        <pattern
          id={id}
          width={40 * scale}
          height={height}
          patternUnits="userSpaceOnUse"
        >
          <g transform={`scale(${scale})`}>
            <rect width="40" height="20" fill="var(--color-emerald-700)" />
            <g fill="none" stroke="var(--color-gold-400)" strokeWidth="1.2">
              <rect x="10" y="3" width="14" height="14" />
              <rect x="10" y="3" width="14" height="14" transform="rotate(45 17 10)" />
            </g>
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
