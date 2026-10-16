import { cn } from '@/lib/utils/cn';

/** How loudly the vaulting reads. `quiet` is the original three-tier whisper. */
export type MuqarnasDensity = 'quiet' | 'bold';

export type MuqarnasTone = 'primary' | 'ink' | 'ink-strong' | 'gold';

const TONE_CLASS: Record<MuqarnasTone, string> = {
  primary: 'text-primary',
  ink: 'text-ornament',
  'ink-strong': 'text-ornament-strong',
  gold: 'text-ornament-gold',
};

/*
  `base` is the front tier's opacity and `step` how much each tier behind it
  recedes. Bold was first tried at 0.55 and read as a solid painted band rather
  than as corbelling — the cells stopped being separable. 0.38 keeps the front
  tier clearly architectural while leaving the tiers behind it distinguishable.
*/
const DENSITY = {
  quiet: { tiers: 3, base: 0.3, step: 0.07, height: 'h-10 sm:h-14' },
  bold: { tiers: 4, base: 0.38, step: 0.08, height: 'h-12 sm:h-18' },
} as const;

type MuqarnasProps = {
  /** Overrides the density's tier count. Three reads as architecture; many more reads as noise. */
  tiers?: number;
  /** Point the vaulting downward (default) or upward. */
  flip?: boolean;
  density?: MuqarnasDensity;
  tone?: MuqarnasTone;
  /**
   * The colour cells are separated with. Defaults to the page background, which
   * is right almost everywhere — but a muqarnas sitting on `bg-surface-sunken`
   * or a gradient needs telling, or the seam reads as a bright halo around every
   * cell. That is invisible at `quiet` and obvious at `bold`.
   */
  seam?: string;
  className?: string;
};

const CELL_W = 48;
const CELL_H = 26;
const COLS = 24;

/**
 * Muqarnas — the stalactite vaulting that fills the transition between a wall
 * and a dome. Rendered as tiers of pointed cells, each tier inset and offset by
 * half a cell so the niches nest the way real muqarnas corbelling does.
 *
 * preserveAspectRatio is deliberately *not* "none": squashing the viewBox turns
 * the pointed cells into a wavy blob and loses the whole reference.
 */
export function Muqarnas({
  tiers,
  flip = false,
  density = 'quiet',
  tone = 'primary',
  seam = 'var(--ornament-seam)',
  className,
}: MuqarnasProps) {
  const preset = DENSITY[density];
  const tierCount = tiers ?? preset.tiers;
  const height = tierCount * CELL_H;
  const width = CELL_W * COLS;

  return (
    <div
      aria-hidden="true"
      data-decorative
      className={cn(
        'pointer-events-none w-full leading-none select-none',
        TONE_CLASS[tone],
        className,
      )}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid slice"
        className={cn(preset.height, 'w-full', flip && 'rotate-180')}
        role="presentation"
      >
        {Array.from({ length: tierCount }, (_, tier) => {
          const y = tier * CELL_H;
          // Half-cell offset per tier: the nesting that makes muqarnas read as
          // corbelling rather than as a row of identical arches.
          const offset = tier % 2 === 0 ? 0 : CELL_W / 2;
          // Receding tiers fade — depth without a drop shadow.
          const opacity = Math.max(0.05, preset.base - tier * preset.step);

          return (
            <g key={tier} opacity={opacity}>
              {Array.from({ length: COLS + 1 }, (_, i) => {
                const x = i * CELL_W - offset;
                const midX = x + CELL_W / 2;
                // Pointed cell: two ogee curves meeting at an apex.
                const d = [
                  `M${x},${y + CELL_H}`,
                  `L${x},${y + CELL_H * 0.55}`,
                  `Q${x},${y} ${midX},${y}`,
                  `Q${x + CELL_W},${y} ${x + CELL_W},${y + CELL_H * 0.55}`,
                  `L${x + CELL_W},${y + CELL_H}`,
                  'Z',
                ].join(' ');

                return <path key={i} d={d} fill="currentColor" stroke={seam} strokeWidth="1.5" />;
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
