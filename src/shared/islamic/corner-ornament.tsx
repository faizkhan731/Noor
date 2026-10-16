import { cn } from '@/lib/utils/cn';
import { regularPolygon, starPoints } from './geometry';

export type OrnamentTone = 'ink' | 'ink-quiet' | 'ink-strong' | 'gold';

export const ORNAMENT_TONE_CLASS: Record<OrnamentTone, string> = {
  ink: 'text-ornament',
  'ink-quiet': 'text-ornament-quiet',
  'ink-strong': 'text-ornament-strong',
  gold: 'text-ornament-gold',
};

export type OrnamentCorner = 'start-top' | 'end-top' | 'start-bottom' | 'end-bottom';

/**
 * One drawing serves four corners.
 *
 * The spandrel is authored for `start-top` and reoriented by rotation, so the
 * four can never drift apart. Placement uses logical insets, which means the
 * whole set mirrors correctly under RTL for free — the rotations then read the
 * other way round, which is exactly what a mirrored page wants.
 */
const CORNER: Record<OrnamentCorner, { place: string; spin: string }> = {
  'start-top': { place: 'start-0 top-0', spin: '' },
  'end-top': { place: 'end-0 top-0', spin: 'rotate-90' },
  'end-bottom': { place: 'end-0 bottom-0', spin: 'rotate-180' },
  'start-bottom': { place: 'start-0 bottom-0', spin: '-rotate-90' },
};

type CornerOrnamentProps = {
  corner?: OrnamentCorner;
  /** Rendered size in px. Keep small below `lg` — see the overflow note in the plan. */
  size?: number;
  tone?: OrnamentTone;
  className?: string;
};

/**
 * A quarter-rosette spandrel — the ornament that fills the triangle left over
 * where an arch meets its frame.
 *
 * Decorative throughout: aria-hidden, non-interactive, hidden in print.
 */
export function CornerOrnament({
  corner = 'start-top',
  size = 96,
  tone = 'ink',
  className,
}: CornerOrnamentProps) {
  const { place, spin } = CORNER[corner];

  return (
    <svg
      aria-hidden="true"
      data-decorative
      role="presentation"
      focusable="false"
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={cn(
        'pointer-events-none absolute select-none',
        place,
        spin,
        ORNAMENT_TONE_CLASS[tone],
        className,
      )}
    >
      <g fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round">
        {/* The rosette sits at the corner itself, so only a quarter of it shows —
            which is what makes it read as a fragment of a larger field rather
            than as a sticker placed in the corner. */}
        <polygon points={starPoints(0, 0, 74, 32)} />
        <polygon points={regularPolygon(0, 0, 32, 8, Math.PI / 8)} />
        <polygon points={regularPolygon(0, 0, 52, 8, Math.PI / 8)} strokeOpacity="0.6" />
        {/* Two arcs closing the spandrel against the frame. */}
        <path d="M96,0 A96,96 0 0 1 0,96" strokeOpacity="0.75" />
        <path d="M78,0 A78,78 0 0 1 0,78" strokeOpacity="0.4" />
        {/* A single bud where the arcs turn — the punctuation of the piece. */}
        <circle cx="61.5" cy="61.5" r="4.5" />
      </g>
    </svg>
  );
}

type CornerOrnamentsProps = Omit<CornerOrnamentProps, 'corner'>;

/** All four corners of the nearest positioned ancestor. */
export function CornerOrnaments({ className, ...props }: CornerOrnamentsProps) {
  return (
    <>
      <CornerOrnament corner="start-top" className={className} {...props} />
      <CornerOrnament corner="end-top" className={className} {...props} />
      <CornerOrnament corner="start-bottom" className={className} {...props} />
      <CornerOrnament corner="end-bottom" className={className} {...props} />
    </>
  );
}
