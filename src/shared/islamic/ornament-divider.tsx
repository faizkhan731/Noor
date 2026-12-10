import { cn } from '@/lib/utils/cn';
import { regularPolygon, starPoints } from './geometry';

type OrnamentDividerProps = {
  /** `khatim` = eight-fold star; `rosette` = twelve-fold, a little richer. */
  glyph?: 'khatim' | 'rosette';
  /** Width of the whole device. `sm` under a heading, `md` between sections. */
  size?: 'sm' | 'md';
  className?: string;
};

const WIDTH = { sm: 'max-w-48', md: 'max-w-sm' } as const;

/**
 * A single, centred ornament flanked by gold hairlines — the accent that
 * replaces a full-bleed frieze between two sections.
 *
 * The premium redesign (ADR-008) moves the bands and muqarnas from "between
 * every section" to "once or twice per page, where the page changes register".
 * Everywhere else, the break is this: one khatim on a line, the way a
 * manuscript marks a pause. It is Zone 1 by construction — nothing sits on it —
 * so it can use the gold line token at full strength.
 */
export function OrnamentDivider({
  glyph = 'khatim',
  size = 'md',
  className,
}: OrnamentDividerProps) {
  return (
    <div
      aria-hidden="true"
      data-decorative
      className={cn(
        'pointer-events-none mx-auto flex w-full items-center gap-3 select-none',
        WIDTH[size],
        className,
      )}
    >
      {/* The rules fade toward the outside so the device has no hard ends. A
          gradient direction is physical, so each rule mirrors itself under RTL. */}
      <span
        className="h-px flex-1 rtl:-scale-x-100"
        style={{
          backgroundImage: 'linear-gradient(to right, transparent, var(--ornament-gold-line))',
        }}
      />
      <span className="size-1 shrink-0 rotate-45 bg-[var(--ornament-gold-line)]" />
      <svg
        viewBox="0 0 40 40"
        className="size-6 shrink-0 text-[var(--ornament-gold-line)]"
        role="presentation"
        focusable="false"
      >
        <g fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round">
          {glyph === 'khatim' ? (
            <>
              <polygon points={starPoints(20, 20, 18, 8)} />
              <polygon points={regularPolygon(20, 20, 6, 8, Math.PI / 8)} />
            </>
          ) : (
            <>
              <polygon points={starPoints(20, 20, 18, 9, 12)} />
              <circle cx="20" cy="20" r="5" />
            </>
          )}
        </g>
        <circle cx="20" cy="20" r="1.6" fill="currentColor" />
      </svg>
      <span className="size-1 shrink-0 rotate-45 bg-[var(--ornament-gold-line)]" />
      <span
        className="h-px flex-1 rtl:-scale-x-100"
        style={{
          backgroundImage: 'linear-gradient(to left, transparent, var(--ornament-gold-line))',
        }}
      />
    </div>
  );
}
