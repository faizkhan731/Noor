import type { ElementType, ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

type SectionFrameProps = {
  children: ReactNode;
  /** `cartouche` = lobed ends, for a heading. `frame` = rectangle with corner ticks. */
  variant?: 'cartouche' | 'frame';
  tone?: 'gold' | 'ink';
  as?: ElementType;
  className?: string;
};

/**
 * A drawn frame around a block — the cartouche an inscription sits in.
 *
 * An overlaid SVG rather than a CSS border, for two reasons. `@layer base` sets
 * `border-color` on every element, so a gold border spends its life fighting
 * that; and a `<path>` is a real drawable thing, which is what lets the same
 * frame animate itself in through `<DrawnFrame>` without being re-authored.
 */
export function SectionFrame({
  children,
  variant = 'cartouche',
  tone = 'gold',
  as: Tag = 'div',
  className,
}: SectionFrameProps) {
  const stroke = tone === 'gold' ? 'var(--ornament-gold-line)' : 'var(--ornament-ink-strong)';

  return (
    <Tag className={cn('relative', className)}>
      {children}
      <svg
        aria-hidden="true"
        data-decorative
        role="presentation"
        focusable="false"
        viewBox="0 0 100 40"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full select-none"
      >
        <g
          fill="none"
          stroke={stroke}
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        >
          {variant === 'cartouche' ? (
            <>
              {/* Lobed ends: the shape a name is set into on a tile panel. The
                  flanks are straight so long headings do not distort the lobes —
                  preserveAspectRatio="none" stretches this box horizontally. */}
              <path d="M6,2 L94,2 L98,20 L94,38 L6,38 L2,20 Z" />
              {/* The second, inner rule. A real cartouche is a double line; a
                  single one reads as a text box with its corners cut. */}
              <path d="M7.5,5 L92.5,5 L95.5,20 L92.5,35 L7.5,35 L4.5,20 Z" strokeOpacity="0.45" />
            </>
          ) : (
            <>
              <path d="M1,1 L99,1 L99,39 L1,39 Z" />
              {/* Corner ticks, drawn inside so they survive the stretch. */}
              <path d="M1,7 L7,1 M99,7 L93,1 M1,33 L7,39 M99,33 L93,39" strokeOpacity="0.7" />
            </>
          )}
        </g>
      </svg>
    </Tag>
  );
}
