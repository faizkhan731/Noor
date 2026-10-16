import { cn } from '@/lib/utils/cn';
import { type OrnamentTone } from './corner-ornament';
import { GeometricPattern, type PatternMotif } from './geometric-pattern';
import { GoldRule } from './gold-rule';

type GeometricBandProps = {
  motif?: PatternMotif;
  /** Band height. `md` reads as a frieze; `sm` as a joint; `xs` as an inlay. */
  height?: 'xs' | 'sm' | 'md';
  /**
   * `full` bleeds edge to edge (the original). `contained` sits inside the
   * content width with faded ends — an inlay rather than a wall, which is what
   * a band wants to be when it is an accent and not a structural break.
   */
  width?: 'full' | 'contained';
  tone?: OrnamentTone;
  /** Gold hairlines top and bottom, the way a real frieze is bounded. */
  rules?: boolean;
  /** Tile size. Smaller than a page plane, because a band is read at a glance. */
  scale?: number;
  className?: string;
};

const HEIGHT = { xs: 'h-8', sm: 'h-12', md: 'h-18' } as const;

/**
 * A full-bleed ornamental strip between two sections.
 *
 * This is the primitive that lets the ornament be genuinely bold. Pattern
 * behind body copy has to stay near-invisible to keep text legible; a band
 * carries no text at all, so it can run at the strong tier and do the work of
 * making the page read as Islamic without costing a single point of contrast.
 *
 * The pattern's own `opacity` is left alone — `tone` supplies the alpha, so
 * this composites predictably against whatever it sits on.
 *
 * **Use sparingly** (ADR-008): at most one band per page, where the page
 * changes register. Between ordinary sections use `<OrnamentDivider>` or just
 * the section's own spacing. The default tone is `ink` (16%), the middle of
 * Zone 1; reach for `ink-strong` only on a band that stands alone.
 */
export function GeometricBand({
  motif = 'strapwork',
  height = 'md',
  width = 'full',
  tone = 'ink',
  rules = true,
  scale = 56,
  className,
}: GeometricBandProps) {
  return (
    <div
      aria-hidden="true"
      data-decorative
      className={cn(
        'pointer-events-none relative w-full select-none',
        width === 'contained' && 'mx-auto max-w-5xl ps-5 pe-5 sm:ps-8 sm:pe-8',
        className,
      )}
    >
      {rules && <GoldRule />}
      <div className={cn('relative w-full overflow-hidden', HEIGHT[height])}>
        <GeometricPattern motif={motif} scale={scale} tone={tone} strokeWidth={1.25} fade="edges" />
      </div>
      {rules && <GoldRule />}
    </div>
  );
}
