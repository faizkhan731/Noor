import type { ElementType, ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';
import { ARCH_PATHS, ARCH_VIEWBOX } from './arch-paths';

/**
 * Only the silhouettes that have a matching `@utility arch-*` mask in
 * globals.css belong here — `<Arch>` clips its children, so a variant without a
 * mask would render as an unclipped rectangle. arch-paths.ts also exports
 * stroke-only FRAME_PATHS; they are deliberately not in this map.
 */
const SHAPES = {
  pointed: 'arch-pointed',
  ogee: 'arch-ogee',
  horseshoe: 'arch-horseshoe',
} as const;

type ArchProps = {
  children?: ReactNode;
  /** pointed = mihrab silhouette (default) · ogee = onion · horseshoe = Andalusi */
  variant?: keyof typeof SHAPES;
  /** Hairline gold frame tracing the silhouette. Use sparingly — gold is punctuation. */
  bordered?: boolean;
  className?: string;
  as?: ElementType;
};

/**
 * The signature shape: a mihrab silhouette whose apex is a true point.
 *
 * Implemented as an SVG mask (see globals.css) rather than border-radius,
 * because a radius produces a dome and loses the whole architectural reference.
 * The mask clips real content — photos, patterns, gradients — and scales to any
 * aspect ratio.
 */
export function Arch({
  children,
  variant = 'pointed',
  bordered = false,
  className,
  as: Tag = 'div',
}: ArchProps) {
  return (
    <Tag className={cn('relative', SHAPES[variant], className)}>
      {children}
      {bordered && (
        <svg
          aria-hidden="true"
          data-decorative
          viewBox={ARCH_VIEWBOX}
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <path
            d={ARCH_PATHS[variant]}
            fill="none"
            stroke="var(--color-gold-500)"
            strokeOpacity="0.55"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
    </Tag>
  );
}
