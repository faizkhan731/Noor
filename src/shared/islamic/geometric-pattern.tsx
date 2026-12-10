import { cn } from '@/lib/utils/cn';
import { petal, regularPolygon, rotations, starPoints } from './geometry';

export type PatternMotif =
  | 'rosette8'
  | 'girih'
  | 'zellige'
  | 'stars'
  | 'rosette12'
  | 'islimi'
  | 'strapwork'
  | 'star-lattice';

/**
 * Where the ornament's colour and alpha come from.
 *
 * `current` inherits the surrounding text colour and pairs with an explicit
 * `opacity` — the original behaviour, kept so existing call sites render
 * unchanged. Everything else reads an `--ornament-*` token, which carries its
 * own alpha; a token is one number to tune per theme and, unlike stacked
 * `opacity`, two ornament layers over each other stay predictable.
 */
export type PatternTone = 'current' | 'ink' | 'ink-quiet' | 'ink-strong' | 'gold';

const TONE_CLASS: Record<Exclude<PatternTone, 'current'>, string> = {
  ink: 'text-ornament',
  'ink-quiet': 'text-ornament-quiet',
  'ink-strong': 'text-ornament-strong',
  gold: 'text-ornament-gold',
};

type GeometricPatternProps = {
  motif?: PatternMotif;
  /** Tile size in px. Larger reads as architecture; smaller reads as textile. */
  scale?: number;
  /**
   * 0–1. Only meaningful with `tone="current"` — a token tone carries its own
   * alpha. Prefer choosing a tone; see the three-zone rule in
   * docs/06-design-system.md for which surface gets which.
   */
  opacity?: number;
  tone?: PatternTone;
  /** Line weight. Weight reads as architecture far more cheaply than alpha does. */
  strokeWidth?: number;
  /**
   * How the pattern leaves the frame.
   *
   * `vignette` is the one that matters: it cuts a hole under the middle of the
   * box, so a plane can be genuinely bold at its edges while being *absent*
   * behind the headline — not merely faint. Text over it composites against the
   * surface colour and nothing else.
   */
  fade?: 'none' | 'bottom' | 'top' | 'radial' | 'vignette' | 'edges';
  className?: string;
};

/**
 * Islamic geometric texture, drawn as a tiling SVG pattern.
 *
 * Purely decorative: aria-hidden, non-interactive, and excluded from print via
 * data-decorative. The motifs are the real thing — the eight- and twelve-fold
 * khatim, girih strapwork, the octagon-and-square zellige tessellation, and the
 * islimi vegetal scroll — not clip art.
 *
 * Every generator is deterministic (see ./geometry), because these components
 * prerender under Cache Components.
 */
export function GeometricPattern({
  motif = 'rosette8',
  scale = 80,
  opacity,
  tone = 'current',
  strokeWidth = 1,
  fade = 'none',
  className,
}: GeometricPatternProps) {
  const s = scale;
  const h = s / 2;

  /*
    Every prop that changes the drawing must appear in the id. `fill="url(#id)"`
    resolves to the *first* element with that id in the document — so two planes
    differing only in stroke weight would silently both render the first one's
    geometry, with no error and no obvious cause. `tone` is deliberately absent:
    it is a class on the wrapper and does not touch the pattern's geometry.
  */
  const id = `noor-pattern-${motif}-${s}-${Math.round(strokeWidth * 100)}`;

  const maskImage =
    fade === 'bottom'
      ? 'linear-gradient(to bottom, black 0%, black 55%, transparent 100%)'
      : fade === 'top'
        ? 'linear-gradient(to top, black 0%, black 55%, transparent 100%)'
        : fade === 'radial'
          ? 'radial-gradient(ellipse 80% 70% at 50% 40%, black 0%, transparent 100%)'
          : fade === 'vignette'
            ? // The transparent core has to be generous. A narrow hole leaves the
              // pattern crowding the headline's descenders, which reads as dirt
              // rather than as texture — worse than having no hole at all.
              'radial-gradient(ellipse 68% 58% at 50% 44%, transparent 0%, transparent 55%, black 100%)'
            : fade === 'edges'
              ? // Symmetric, so it is identical under RTL and needs no logical equivalent.
                'linear-gradient(to right, transparent, black 12%, black 88%, transparent)'
              : undefined;

  // A token tone bakes its alpha in, so the SVG stays fully opaque.
  const svgOpacity = tone === 'current' ? (opacity ?? 0.04) : (opacity ?? 1);

  // The strapwork gap: where one strap passes beneath another, the lower one
  // simply stops. Real interlace, no seam colour to go wrong over a gradient.
  const knot = h * 0.4;
  const gap = knot * 1.35;
  const diag = gap / Math.SQRT2;

  return (
    <div
      aria-hidden="true"
      data-decorative
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden',
        tone !== 'current' && TONE_CLASS[tone],
        className,
      )}
      style={maskImage ? { maskImage, WebkitMaskImage: maskImage } : undefined}
    >
      <svg className="h-full w-full" style={{ opacity: svgOpacity }}>
        <defs>
          <pattern id={id} width={s} height={s} patternUnits="userSpaceOnUse">
            <g
              fill="none"
              stroke="currentColor"
              strokeWidth={strokeWidth}
              strokeLinejoin="round"
              strokeLinecap="round"
            >
              {motif === 'rosette8' && (
                <>
                  {/* Khatim — the eight-fold star, two squares in rotation */}
                  <polygon points={starPoints(h, h, h * 0.78, h * 0.34)} />
                  <polygon points={regularPolygon(h, h, h * 0.34, 8, Math.PI / 8)} />
                  {/* Quarter stars at the corners so the tile reads seamlessly */}
                  <polygon points={starPoints(0, 0, h * 0.44, h * 0.19)} />
                  <polygon points={starPoints(s, 0, h * 0.44, h * 0.19)} />
                  <polygon points={starPoints(0, s, h * 0.44, h * 0.19)} />
                  <polygon points={starPoints(s, s, h * 0.44, h * 0.19)} />
                </>
              )}

              {motif === 'rosette12' && (
                <>
                  {/* The twelve-fold register — Seljuk and Timurid rather than
                      Maghrebi. Denser than the khatim, so it wants a larger
                      `scale` to avoid reading as a doily. */}
                  <polygon points={starPoints(h, h, h * 0.8, h * 0.36, 12)} />
                  <polygon points={regularPolygon(h, h, h * 0.62, 12, Math.PI / 12)} />
                  <polygon points={regularPolygon(h, h, h * 0.36, 12)} />
                  <polygon points={starPoints(0, 0, h * 0.4, h * 0.18, 12)} />
                  <polygon points={starPoints(s, 0, h * 0.4, h * 0.18, 12)} />
                  <polygon points={starPoints(0, s, h * 0.4, h * 0.18, 12)} />
                  <polygon points={starPoints(s, s, h * 0.4, h * 0.18, 12)} />
                </>
              )}

              {motif === 'girih' && (
                <>
                  {/* Interlacing strapwork: a diagonal lattice crossed by a
                      rotated square, the underlying grammar of girih tiling */}
                  <path d={`M0,${h} L${h},0 L${s},${h} L${h},${s} Z`} />
                  <path d={`M0,0 L${s},${s} M${s},0 L0,${s}`} strokeOpacity="0.5" />
                  <polygon points={regularPolygon(h, h, h * 0.42, 8, Math.PI / 8)} />
                </>
              )}

              {motif === 'zellige' && (
                <>
                  {/* Octagon-and-square tessellation, the workhorse of zellige */}
                  <polygon points={regularPolygon(h, h, h * 0.72, 8, Math.PI / 8)} />
                  <polygon points={regularPolygon(0, 0, h * 0.3, 4)} />
                  <polygon points={regularPolygon(s, 0, h * 0.3, 4)} />
                  <polygon points={regularPolygon(0, s, h * 0.3, 4)} />
                  <polygon points={regularPolygon(s, s, h * 0.3, 4)} />
                </>
              )}

              {motif === 'strapwork' && (
                <>
                  {/* Eight straps woven through a central octagonal knot. The
                      weave is honest: each strap stops at the knot's edge
                      instead of being hidden under a casing painted in the
                      background colour, which would show as a hard edge the
                      moment this sits on a gradient. */}
                  <polygon points={regularPolygon(h, h, knot, 8, Math.PI / 8)} />
                  <path
                    d={[
                      `M${h},0 L${h},${(h - gap).toFixed(2)}`,
                      `M${h},${s} L${h},${(h + gap).toFixed(2)}`,
                      `M0,${h} L${(h - gap).toFixed(2)},${h}`,
                      `M${s},${h} L${(h + gap).toFixed(2)},${h}`,
                    ].join(' ')}
                  />
                  <path
                    d={[
                      `M0,0 L${(h - diag).toFixed(2)},${(h - diag).toFixed(2)}`,
                      `M${s},${s} L${(h + diag).toFixed(2)},${(h + diag).toFixed(2)}`,
                      `M${s},0 L${(h + diag).toFixed(2)},${(h - diag).toFixed(2)}`,
                      `M0,${s} L${(h - diag).toFixed(2)},${(h + diag).toFixed(2)}`,
                    ].join(' ')}
                    strokeOpacity="0.65"
                  />
                </>
              )}

              {motif === 'islimi' && (
                <>
                  {/* Arabesque — the vegetal counterpart to the geometry. Four
                      leaves on a rotational axis, rotated by SVG rather than by
                      four sets of trig, plus a counter-scroll on the diagonal
                      so the tile does not read as a plus sign. */}
                  {rotations(4, h, h).map((transform, i) => (
                    <path key={i} d={petal(h, h, h * 0.82)} transform={transform} />
                  ))}
                  {rotations(4, h, h).map((transform, i) => (
                    <path
                      key={`d${i}`}
                      d={petal(h, h, h * 0.46, 0.55)}
                      transform={`${transform} rotate(45 ${h} ${h})`}
                      strokeOpacity="0.6"
                    />
                  ))}
                  <circle cx={h} cy={h} r={h * 0.12} />
                  {/* Corner buds tie the tile to its neighbours. */}
                  <circle cx={0} cy={0} r={h * 0.1} strokeOpacity="0.5" />
                  <circle cx={s} cy={0} r={h * 0.1} strokeOpacity="0.5" />
                  <circle cx={0} cy={s} r={h * 0.1} strokeOpacity="0.5" />
                  <circle cx={s} cy={s} r={h * 0.1} strokeOpacity="0.5" />
                </>
              )}

              {motif === 'star-lattice' && (
                <>
                  {/* A true eight-point-star tessellation: a khatim at the
                      centre whose points reach the edge midpoints, quarter
                      khatim at the corners, and the connecting kite/square
                      grid between them. Reads as girih; tiles seamlessly. */}
                  <polygon points={starPoints(h, h, h * 0.92, h * 0.5)} />
                  <polygon points={regularPolygon(h, h, h * 0.4, 8, Math.PI / 8)} />
                  <polygon points={starPoints(0, 0, h * 0.92, h * 0.5)} />
                  <polygon points={starPoints(s, 0, h * 0.92, h * 0.5)} />
                  <polygon points={starPoints(0, s, h * 0.92, h * 0.5)} />
                  <polygon points={starPoints(s, s, h * 0.92, h * 0.5)} />
                  <path
                    d={`M${h},${h * 0.08} L${h},${-h * 0.08} M${h},${s - h * 0.08} L${h},${s + h * 0.08}`}
                    strokeOpacity="0.5"
                  />
                </>
              )}

              {motif === 'stars' && (
                <>
                  <polygon points={starPoints(h, h, h * 0.4, h * 0.17)} fill="currentColor" />
                  <polygon
                    points={starPoints(0, 0, h * 0.22, h * 0.09)}
                    fill="currentColor"
                    strokeWidth="0"
                  />
                  <polygon
                    points={starPoints(s, s, h * 0.22, h * 0.09)}
                    fill="currentColor"
                    strokeWidth="0"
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
}
