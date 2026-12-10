import { ShieldCheck } from 'lucide-react';

import { VERIFICATION_LEVELS, type VerificationLevel } from '@/config/site';
import { formatDayShort } from '@/lib/format/date';
import { cn } from '@/lib/utils/cn';

/**
 * Verification as a plain line of text with a check (ADR-013): what was
 * checked, and when. Not a pill — the claim is the words, so colour is never
 * the only carrier and there is no chrome competing with the name.
 *
 * Levels that Noor has not reviewed against documents (`unverified`,
 * `email_verified`) get a quiet muted line with no check, so the absence is
 * stated rather than dressed up (PRD TS-8).
 */
export function VerifiedLine({
  level,
  verifiedAt,
  className,
  size = 'md',
}: {
  level: VerificationLevel;
  verifiedAt?: string | null;
  className?: string;
  size?: 'md' | 'lg';
}) {
  const meta = VERIFICATION_LEVELS[level];
  const checked = meta.rank >= 2;
  const date = verifiedAt ? formatDayShort(verifiedAt) : null;

  return (
    <p
      className={cn(
        'flex items-center gap-1.5 font-semibold',
        size === 'lg' ? 'text-lg' : 'text-[0.9375rem]',
        checked ? 'text-primary' : 'text-muted-foreground',
        className,
      )}
    >
      {checked && (
        <ShieldCheck
          className={cn('shrink-0', size === 'lg' ? 'size-6' : 'size-5')}
          aria-hidden="true"
        />
      )}
      <span>
        {meta.label}
        {checked && date ? ` · reviewed ${date}` : ''}
      </span>
    </p>
  );
}
