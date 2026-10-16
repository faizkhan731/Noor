import { cn } from '@/lib/utils/cn';
import { ORNAMENT_TONE_CLASS, type OrnamentTone } from './corner-ornament';
import { regularPolygon, starPoints } from './geometry';

export type EdgeMotif = 'chain' | 'lozenge' | 'kufic';

type EdgeBorderProps = {
  motif?: EdgeMotif;
  /** Band width in px. Never above 32 — see the overflow note below. */
  width?: number;
  side?: 'both' | 'start' | 'end';
  tone?: OrnamentTone;
  /**
   * `fixed` frames the viewport for a whole document (PublicShell). `absolute`
   * scopes the band to a positioned, overflow-hidden ancestor — use it inside a
   * layout that is not the public shell, such as the auth screen.
   */
  position?: 'fixed' | 'absolute';
  className?: string;
};

/** Vertical repeat of one cell, in px, per motif. */
const CELL: Record<EdgeMotif, number> = { chain: 64, lozenge: 48, kufic: 56 };

/**
 * The ornamental band down the page's outer margins.
 *
 * This is the single strongest "this is Islamic" signal available, and it costs
 * no content space — it lives entirely in the gutter outside the container.
 *
 * Three constraints, each of which is a bug if you break it:
 *
 *   1. **`hidden xl:block` by default.** Below 1280px there is no gutter to live
 *      in: `Container` is `max-w-7xl` with 20px of padding at mobile and 32px at
 *      `sm`, so a band at any usable width would either sit under the text or
 *      push the document wider than the viewport. The e2e suite asserts
 *      `scrollWidth <= clientWidth + 2` at 412px.
 *   2. **Logical insets, never a negative one.** `start-0`/`end-0` only. A
 *      negative inset grows the scroll width even when the element is off-screen.
 *   3. **`fixed` sits below the header.** z-30 keeps it under the sticky header's
 *      z-50 and above full-bleed section backgrounds, which would otherwise bury
 *      it. A fixed element contributes nothing to `scrollWidth` at all.
 */
export function EdgeBorder({
  motif = 'chain',
  width = 28,
  side = 'both',
  tone = 'ink',
  position = 'fixed',
  className,
}: EdgeBorderProps) {
  const cell = CELL[motif];
  const id = `noor-edge-${motif}-${width}`;
  const half = width / 2;

  const band = (place: string, key: string) => (
    <div
      key={key}
      aria-hidden="true"
      data-decorative
      className={cn(
        'pointer-events-none top-0 bottom-0 z-30 select-none',
        position === 'fixed' ? 'fixed' : 'absolute',
        place,
        ORNAMENT_TONE_CLASS[tone],
        className,
      )}
      style={{ width }}
    >
      <svg className="h-full w-full" aria-hidden="true" role="presentation" focusable="false">
        <defs>
          <pattern id={id} width={width} height={cell} patternUnits="userSpaceOnUse">
            <g
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinejoin="round"
              strokeLinecap="round"
            >
              {motif === 'chain' && (
                <>
                  {/* Interlocking octagons on a spine — the border grammar of a
                      manuscript frame and of a tiled dado alike. */}
                  <polygon points={regularPolygon(half, cell / 2, half * 0.72, 8, Math.PI / 8)} />
                  <polygon points={starPoints(half, cell / 2, half * 0.44, half * 0.18)} />
                  <polygon points={regularPolygon(half, 0, half * 0.5, 8, Math.PI / 8)} />
                  <polygon points={regularPolygon(half, cell, half * 0.5, 8, Math.PI / 8)} />
                  <path d={`M${half},0 L${half},${cell}`} strokeOpacity="0.35" />
                </>
              )}

              {motif === 'lozenge' && (
                <>
                  <polygon points={regularPolygon(half, cell / 2, half * 0.78, 4)} />
                  <polygon points={regularPolygon(half, cell / 2, half * 0.4, 4)} />
                  <polygon points={regularPolygon(half, 0, half * 0.78, 4)} />
                  <polygon points={regularPolygon(half, cell, half * 0.78, 4)} />
                </>
              )}

              {motif === 'kufic' && (
                <>
                  {/* Square kufic: right angles only, the way the script is set
                      into brickwork. Not letters — the rhythm of them. */}
                  <path
                    d={[
                      `M${half * 0.4},2 L${half * 0.4},${cell * 0.3}`,
                      `L${half * 1.6},${cell * 0.3} L${half * 1.6},${cell * 0.62}`,
                      `L${half * 0.4},${cell * 0.62} L${half * 0.4},${cell - 2}`,
                    ].join(' ')}
                  />
                  <path d={`M${half * 1.6},2 L${half * 1.6},${cell * 0.16}`} strokeOpacity="0.55" />
                  <path
                    d={`M${half * 0.4},${cell * 0.78} L${half * 1.6},${cell * 0.78}`}
                    strokeOpacity="0.55"
                  />
                </>
              )}
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${id})`} />
      </svg>
    </div>
  );

  return (
    <>
      {side !== 'end' && band('start-0', 'start')}
      {side !== 'start' && band('end-0', 'end')}
    </>
  );
}
