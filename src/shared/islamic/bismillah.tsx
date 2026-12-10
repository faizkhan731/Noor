import { cn } from '@/lib/utils/cn';

type BismillahProps = {
  size?: 'sm' | 'md' | 'lg';
  /** Show the Latin transliteration/translation beneath. Off by default. */
  translation?: boolean;
  className?: string;
};

const SIZES = {
  sm: 'text-2xl leading-[2.1]',
  md: 'text-3xl leading-[2.1] sm:text-4xl',
  lg: 'text-4xl leading-[2.1] sm:text-5xl',
} as const;

/**
 * The basmala as a heading accent: real Amiri text at readable size, gold,
 * undistorted, never faded and never a texture (ADR-007 principle 6). It is the
 * conventional opening of a document, not a quotation, so it carries no citation;
 * for any āyah proper use <ArabicQuote>, which always cites.
 */
export function Bismillah({ size = 'md', translation = false, className }: BismillahProps) {
  return (
    <div className={cn('flex flex-col items-center gap-1 text-center', className)}>
      <p lang="ar" dir="rtl" className={cn('type-arabic text-accent-text', SIZES[size])}>
        بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
      </p>
      {translation && (
        <p className="text-sm text-muted-foreground">
          In the name of God, the Most Gracious, the Most Merciful
        </p>
      )}
    </div>
  );
}
