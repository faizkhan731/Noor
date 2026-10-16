import { cn } from '@/lib/utils/cn';

type GoldRuleProps = {
  /** Centre diamond — for section breaks rather than inline rules. */
  diamond?: boolean;
  className?: string;
};

/**
 * A 1px gradient hairline that fades at both ends. Used under section titles and
 * above the footer. This and the verified badge are the only places gold appears
 * by default; the moment gold becomes a fill, the product looks cheap.
 */
export function GoldRule({ diamond = false, className }: GoldRuleProps) {
  return (
    <div
      aria-hidden="true"
      data-decorative
      className={cn('relative flex w-full items-center justify-center', className)}
    >
      <div className="h-px w-full" style={{ backgroundImage: 'var(--gradient-gold-rule)' }} />
      {diamond && (
        <span className="absolute grid size-3 place-items-center bg-background" aria-hidden="true">
          <span className="size-1.5 rotate-45 bg-[var(--color-gold-500)]" />
        </span>
      )}
    </div>
  );
}
