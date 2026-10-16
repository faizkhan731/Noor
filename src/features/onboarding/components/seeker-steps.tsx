import { Check } from 'lucide-react';

import { cn } from '@/lib/utils/cn';

const SEEKER_STEPS = ['About you', 'What you need'] as const;

/**
 * The seeker's two-step indicator. An ordered list with the current item
 * marked `aria-current="step"`, so the position is announced, not just drawn.
 */
export function SeekerSteps({ current }: { current: 1 | 2 }) {
  return (
    <ol className="flex items-center gap-3">
      {SEEKER_STEPS.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const active = n === current;
        return (
          <li
            key={label}
            aria-current={active ? 'step' : undefined}
            className="flex min-w-0 flex-1 items-center gap-3"
          >
            <span
              className={cn(
                'grid size-8 shrink-0 place-items-center rounded-full border text-sm font-semibold',
                active
                  ? 'border-primary bg-primary text-primary-foreground shadow-sm ring-4 ring-primary/15'
                  : done
                    ? 'border-[var(--color-success)] bg-surface text-[var(--success-text)]'
                    : 'border-border-strong bg-surface text-muted-foreground',
              )}
              data-tabular
            >
              {done ? <Check className="size-4" aria-hidden="true" /> : n}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-xs text-muted-foreground" data-tabular>
                Step {n} of {SEEKER_STEPS.length}
                {done && <span className="sr-only"> (complete)</span>}
              </span>
              <span
                className={cn(
                  'truncate text-sm',
                  active ? 'font-semibold text-foreground' : 'text-subtle-foreground',
                )}
              >
                {label}
              </span>
            </span>
            {n < SEEKER_STEPS.length && (
              <span
                aria-hidden="true"
                className={cn(
                  'hidden h-px flex-1 sm:block',
                  done ? 'bg-[var(--color-success)]/50' : 'bg-border',
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
