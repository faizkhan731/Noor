import { BadgeCheck, ShieldCheck, ShieldQuestion, Sparkles } from 'lucide-react';

import { VERIFICATION_LEVELS, type VerificationLevel } from '@/config/site';
import { formatDayShort } from '@/lib/format/date';
import { cn } from '@/lib/utils/cn';

const ICONS = {
  unverified: ShieldQuestion,
  email_verified: BadgeCheck,
  id_verified: BadgeCheck,
  document_verified: ShieldCheck,
  institution_endorsed: Sparkles,
} as const;

const TONES = {
  unverified: 'bg-surface-sunken text-muted-foreground ring-border',
  email_verified: 'bg-surface-sunken text-subtle-foreground ring-border',
  id_verified: 'bg-primary-subtle text-primary-subtle-foreground ring-primary/20',
  document_verified:
    'bg-[var(--color-gold-100)] text-[var(--color-gold-800)] ring-[var(--color-gold-500)]/40 dark:bg-[var(--accent-subtle)] dark:text-[var(--color-gold-200)]',
  institution_endorsed:
    'bg-[var(--color-gold-200)] text-[var(--color-gold-900)] ring-[var(--color-gold-600)]/50 dark:bg-[var(--accent-subtle)] dark:text-[var(--color-gold-100)]',
} as const;

const SIZES = {
  sm: 'text-[0.6875rem] gap-1 px-1.5 py-0.5 [&>svg]:size-3',
  md: 'text-xs gap-1.5 px-2 py-1 [&>svg]:size-3.5',
  lg: 'text-sm gap-2 px-3 py-1.5 [&>svg]:size-4',
} as const;

type SanadBadgeProps = {
  level: VerificationLevel;
  /** ISO date of the decision. Shown in the tooltip so the claim is dated. */
  verifiedAt?: string | null;
  size?: keyof typeof SIZES;
  showLabel?: boolean;
  className?: string;
};

/**
 * Through `lib/format/date`, which pins the zone.
 *
 * `verified_at` is a timestamptz and this renders inside a trust claim, so an
 * unstated zone could date a verification decision to the wrong day either side of
 * midnight — on the one component whose whole job is "what was checked, and when".
 */
function formatDate(iso: string) {
  return formatDayShort(iso) ?? '';
}

/**
 * The trust signal. Its tooltip states exactly what was checked and when —
 * never a vague endorsement (PRD TS-8). Colour never carries the meaning alone:
 * the label is always available to assistive tech even when visually hidden.
 */
export function SanadBadge({
  level,
  verifiedAt,
  size = 'md',
  showLabel = true,
  className,
}: SanadBadgeProps) {
  const meta = VERIFICATION_LEVELS[level];
  const Icon = ICONS[level];
  const detail = verifiedAt
    ? `${meta.explains} Verified on ${formatDate(verifiedAt)}.`
    : meta.explains;

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full font-semibold ring-1 ring-inset',
        TONES[level],
        SIZES[size],
        className,
      )}
      title={detail}
    >
      <Icon aria-hidden="true" />
      {showLabel ? meta.label : <span className="sr-only">{meta.label}</span>}
    </span>
  );
}
