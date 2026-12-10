import { cn } from '@/lib/utils/cn';
import { regularPolygon, starPoints } from './geometry';

type SignatureDividerProps = {
  /** `md` between sections, `lg` for a major register change. */
  size?: 'md' | 'lg';
  className?: string;
};

const WIDTH = { md: 'max-w-md', lg: 'max-w-2xl' } as const;

/**
 * Noor's signature section break: a double gold hairline (bold over fine)
 * that fades outward, flanked by lozenges, with an eight-point khatim at the
 * centre. The richer sibling of <OrnamentDivider>; use it once per page where
 * the register changes, and OrnamentDivider for ordinary pauses.
 *
 * Zone 1 by construction (nothing sits on it), so it runs at full gold-line.
 */
export function SignatureDivider({ size = 'md', className }: SignatureDividerProps) {
  return (
    <div
      aria-hidden="true"
      data-decorative
      className={cn(
        'pointer-events-none mx-auto flex w-full items-center gap-2 select-none',
        WIDTH[size],
        className,
      )}
    >
      <span className="flex flex-1 flex-col gap-[3px] rtl:-scale-x-100">
        <span
          className="h-px"
          style={{
            backgroundImage: 'linear-gradient(to right, transparent, var(--gold-hairline))',
          }}
        />
        <span
          className="h-px"
          style={{ backgroundImage: 'linear-gradient(to right, transparent, var(--carve-line))' }}
        />
      </span>
      <span className="size-1.5 rotate-45 bg-[var(--gold-hairline)]" />
      <svg
        viewBox="0 0 48 48"
        className="size-9 shrink-0 text-[var(--gold-hairline)]"
        role="presentation"
        focusable="false"
      >
        <g fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round">
          <polygon points={starPoints(24, 24, 22, 9.5, 8)} />
          <polygon points={regularPolygon(24, 24, 11, 8, Math.PI / 8)} />
          <circle cx="24" cy="24" r="4.5" />
        </g>
        <circle cx="24" cy="24" r="1.8" fill="currentColor" />
      </svg>
      <span className="size-1.5 rotate-45 bg-[var(--gold-hairline)]" />
      <span className="flex flex-1 flex-col gap-[3px] rtl:-scale-x-100">
        <span
          className="h-px"
          style={{ backgroundImage: 'linear-gradient(to left, transparent, var(--gold-hairline))' }}
        />
        <span
          className="h-px"
          style={{ backgroundImage: 'linear-gradient(to left, transparent, var(--carve-line))' }}
        />
      </span>
    </div>
  );
}
