import { cn } from '@/lib/utils/cn';

type ArabicQuoteProps = {
  /** The Arabic text, fully vowelled where it is Qur'anic. */
  arabic: string;
  translation: string;
  /**
   * Required, not optional. Qur'anic and prophetic text is never presented
   * unattributed — a reader must be able to check it (docs/06 §1.6).
   */
  reference: string;
  /** Who translated it, when the translation is a published one (e.g. "Saheeh International"). */
  credit?: string | undefined;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
};

const SIZES = {
  sm: 'text-xl sm:text-2xl',
  md: 'text-2xl sm:text-3xl',
  lg: 'text-3xl sm:text-4xl',
} as const;

/**
 * A Qur'anic or prophetic passage, set properly: naskh face, right-to-left,
 * generous leading, always larger than the surrounding Latin text, always cited.
 *
 * Never used as a background texture and never cropped.
 */
export function ArabicQuote({
  arabic,
  translation,
  reference,
  credit,
  size = 'md',
  className,
}: ArabicQuoteProps) {
  return (
    <figure className={cn('flex flex-col items-center gap-3 text-center', className)}>
      <p lang="ar" dir="rtl" className={cn('type-arabic text-accent-text', SIZES[size])}>
        {arabic}
      </p>
      <figcaption className="flex flex-col items-center gap-1">
        <p className="max-w-prose text-balance text-subtle-foreground italic">“{translation}”</p>
        <cite className="type-overline text-muted-foreground not-italic">{reference}</cite>
        {credit && <p className="text-xs text-muted-foreground">Translation: {credit}</p>}
      </figcaption>
    </figure>
  );
}
