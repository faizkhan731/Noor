import { cn } from '@/lib/utils/cn';
import { ALL_ARCH_PATHS, ARCH_VIEWBOX, type AnyArchKey, innerArchTransform } from './arch-paths';
import { GeometricPattern, type PatternMotif } from './geometric-pattern';

type MihrabFrameProps = {
  variant?: AnyArchKey;
  /** The concentric second order. A real niche is never a single line. */
  inner?: boolean;
  /** Pattern clipped to the arch interior. `none` leaves it open. */
  fill?: PatternMotif | 'none';
  /** Tile size for the interior pattern. */
  fillScale?: number;
  className?: string;
};

/**
 * A large architectural arch drawn *behind* content.
 *
 * Deliberately not `<Arch>`. `Arch` is a mask: it clips its children, which is
 * right for an avatar or an icon frame and wrong for a hero — it would cut off
 * the search field, the buttons, and any focus ring that lands inside them.
 * This is a decorative sibling instead. Nothing it renders can clip anything.
 *
 * `preserveAspectRatio="none"`, matching `<Arch>`: the outline has to stretch
 * exactly the way the interior `clipPath` does, and a clipPath in
 * objectBoundingBox units always fills its box. Letterboxing only the stroke
 * would leave the fill and the outline tracing two different arches.
 *
 * The caller therefore owns the aspect ratio — give it a box roughly 5:7, or
 * the silhouette flattens into a dome and loses the reference.
 */
export function MihrabFrame({
  variant = 'pointed',
  inner = true,
  fill = 'none',
  fillScale = 72,
  className,
}: MihrabFrameProps) {
  const d = ALL_ARCH_PATHS[variant];
  const clipId = `noor-mihrab-clip-${variant}`;

  return (
    <div
      aria-hidden="true"
      data-decorative
      className={cn('pointer-events-none absolute select-none', className)}
    >
      {fill !== 'none' && (
        <div
          className="absolute inset-0"
          style={{
            // The interior pattern is clipped by the same silhouette that gets
            // stroked, so the fill can never spill past the outline.
            clipPath: `url(#${clipId})`,
            WebkitClipPath: `url(#${clipId})`,
          }}
        >
          <GeometricPattern
            motif={fill}
            scale={fillScale}
            tone="ink"
            strokeWidth={1.2}
            fade="bottom"
          />
        </div>
      )}

      <svg
        viewBox={ARCH_VIEWBOX}
        preserveAspectRatio="none"
        className="h-full w-full"
        role="presentation"
        focusable="false"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId} clipPathUnits="objectBoundingBox">
            {/* Normalised to the 100×140 viewBox so the clip tracks the box. */}
            <path d={d} transform="scale(0.01 0.0071428571)" />
          </clipPath>
        </defs>
        <path
          d={d}
          fill="none"
          stroke="var(--ornament-gold-line)"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
        {inner && (
          <path
            d={d}
            transform={innerArchTransform(0.075)}
            fill="none"
            stroke="var(--ornament-gold-line)"
            strokeWidth="1"
            strokeOpacity="0.6"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
    </div>
  );
}
