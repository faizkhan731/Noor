import { CRESCENT_PATH, KHATIM_POINTS } from '@/lib/seo/og-theme';
import { cn } from '@/lib/utils/cn';

type CrescentMarkProps = {
  className?: string;
  /** Renders the eight-fold star inside the crescent's opening. */
  withStar?: boolean;
};

/**
 * The Noor mark: a crescent whose opening frames an eight-pointed khatim.
 * Drawn as two overlapping circles (even-odd fill) rather than an imported
 * asset, so it inherits currentColor and stays crisp at any size.
 *
 * The geometry lives in `lib/seo/og-theme.ts` because the Open Graph cards draw
 * the same mark through Satori, which cannot render this component (it relies on
 * `currentColor` inheritance). One source of truth, two renderers.
 */
export function CrescentMark({ className, withStar = true }: CrescentMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn('size-8', className)}
      role="img"
      aria-label="Noor"
      fill="none"
    >
      <path d={CRESCENT_PATH} fill="currentColor" />
      {withStar && <polygon points={KHATIM_POINTS} fill="currentColor" opacity="0.9" />}
    </svg>
  );
}
