import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';

import { cn } from '@/lib/utils/cn';
import { Button } from '@/shared/ui/button';
import { nextBestAction, type ScholarDraft } from '../queries';
import { PUBLISH_THRESHOLD } from '../steps';

/**
 * Profile strength, with its breakdown visible.
 *
 * An opaque percentage is a dark pattern — a scholar being told "you are at
 * 45%" without being told what moves it is being nagged, not helped. And the
 * nudge names **one** action, not nine: a single high-value task converts where
 * a checklist does not (docs/10 §1).
 */
export function CompletionMeter({
  draft,
  showAction = true,
}: {
  draft: ScholarDraft;
  showAction?: boolean;
}) {
  const score = draft.completionScore;
  const canPublish = score >= PUBLISH_THRESHOLD;
  const action = nextBestAction(draft);

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-6 shadow-sm">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="type-overline">Profile strength</p>
          <p className="mt-1 font-display text-4xl leading-none" data-tabular>
            {score}%
          </p>
        </div>
        {canPublish ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-success)]/12 px-2.5 py-1 text-xs font-medium text-[var(--success-text)] ring-1 ring-[var(--color-success)]/25 ring-inset">
            <Check className="size-3.5" aria-hidden="true" />
            Ready to publish
          </span>
        ) : (
          <span className="text-end text-sm text-muted-foreground" data-tabular>
            {PUBLISH_THRESHOLD - score}% to publish
          </span>
        )}
      </div>

      <div className="relative pb-5">
        <div
          className="h-2.5 overflow-hidden rounded-full bg-surface-sunken ring-1 ring-border ring-inset"
          role="progressbar"
          aria-valuenow={score}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Profile completeness"
        >
          <div
            className={cn(
              'h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none',
              canPublish ? 'bg-[var(--color-success)]' : 'bg-primary',
            )}
            style={{ width: `${Math.max(score, 3)}%` }}
          />
        </div>
        {/* Where publishing unlocks. Decorative: the figure beside the score
            already says how far there is to go. Logical inset, so it mirrors
            under RTL with the bar. */}
        <span
          aria-hidden="true"
          className="absolute top-0 flex -translate-x-1/2 flex-col items-center gap-1 rtl:translate-x-1/2"
          style={{ insetInlineStart: `${PUBLISH_THRESHOLD}%` }}
        >
          <span className="h-2.5 w-0.5 rounded-full bg-[var(--accent)]" />
          <span className="text-[0.6875rem] leading-none text-muted-foreground" data-tabular>
            {PUBLISH_THRESHOLD}%
          </span>
        </span>
      </div>

      {showAction && action && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-sm text-subtle-foreground">
            Next: <span className="font-medium text-foreground">{action.label}</span>
            <span className="text-muted-foreground"> (+{action.gain}%)</span>
          </p>
          <Button asChild size="sm" variant="outline">
            <Link href={`/onboarding/scholar/${action.step}`}>
              Do it
              <ArrowRight data-icon="trailing" className="rtl:rotate-180" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      )}

      {showAction && !action && (
        <p className="border-t border-border pt-4 text-sm text-muted-foreground">
          Everything is filled in. You can keep refining it any time.
        </p>
      )}
    </div>
  );
}
