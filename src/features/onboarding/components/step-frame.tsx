'use client';

import Link from 'next/link';
import { AlertCircle, ArrowLeft, ArrowRight, Check, CloudUpload, Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';
import { Enter } from '@/shared/motion/enter';
import { Button } from '@/shared/ui/button';
import { nextStep, prevStep, STEPS, stepIndex, type StepSlug } from '../steps';
import type { SaveState } from './use-step-save';

/**
 * The live save indicator, as a pill.
 *
 * The wrapper is always rendered and is a polite live region, so "Saved" and
 * "Not saved" are announced as they happen rather than only being painted.
 * Each state carries an icon *and* a word — never colour alone.
 */
function SaveStatus({ state }: { state: SaveState }) {
  const pill =
    'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium ring-1 ring-inset';

  return (
    <div role="status" aria-live="polite" className="flex min-h-8 items-center">
      {state === 'saving' && (
        <span className={cn(pill, 'bg-surface-sunken text-subtle-foreground ring-border')}>
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          Saving…
        </span>
      )}
      {state === 'saved' && (
        <span
          className={cn(
            pill,
            'bg-[var(--color-success)]/12 text-[var(--success-text)] ring-[var(--color-success)]/25',
          )}
        >
          <Check className="size-3.5" aria-hidden="true" />
          Saved
        </span>
      )}
      {state === 'error' && (
        <span
          className={cn(
            pill,
            'bg-[var(--color-danger)]/12 text-[var(--danger-text)] ring-[var(--color-danger)]/25',
          )}
        >
          <AlertCircle className="size-3.5" aria-hidden="true" />
          Not saved
        </span>
      )}
      {state === 'idle' && (
        <span className={cn(pill, 'text-muted-foreground ring-border')}>
          <CloudUpload className="size-3.5" aria-hidden="true" />
          Autosaves
        </span>
      )}
    </div>
  );
}

/**
 * Chrome shared by every step: heading, live save status, error surface and
 * navigation.
 *
 * The status line is the load-bearing part. Autosave that gives no feedback
 * reads as "my work is being lost", which is worse than an explicit save button.
 *
 * The action bar is sticky to the bottom of the viewport while the step is on
 * screen, so "Save and continue" is always one tap away on a phone — the long
 * steps (identity, services) are several screens tall there.
 */
export function StepFrame({
  step,
  children,
  state,
  error,
  onContinue,
  continueLabel,
}: {
  step: StepSlug;
  children: ReactNode;
  state: SaveState;
  error: string | null;
  onContinue: () => void;
  continueLabel?: string;
}) {
  const index = stepIndex(step);
  const meta = STEPS[index]!;
  const back = prevStep(step);
  const forward = nextStep(step);

  const finishLater = (
    <Button asChild variant="ghost" size="sm">
      <Link href="/dashboard">Finish later</Link>
    </Button>
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-col gap-2">
          <Enter step={0}>
            <p className="type-overline">
              Step {index + 1} of {STEPS.length}
            </p>
          </Enter>
          <Enter step={1} lcp>
            <h1 className="type-h1">{meta.title}</h1>
          </Enter>
          <Enter step={2}>
            <p className="text-pretty text-subtle-foreground">{meta.blurb}</p>
          </Enter>
        </div>
        <SaveStatus state={state} />
      </div>

      {error && (
        <p
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/8 p-3 text-sm leading-relaxed text-[var(--danger-text)]"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}

      <Enter step={3} className="flex flex-col gap-8">
        {children}
      </Enter>

      {/* Bleeds to the card's edges (the negative margins equal the card's own
          padding, so nothing leaves the card) and pins to the viewport bottom
          while the step is in view. */}
      <div className="sticky bottom-0 z-10 -mx-6 -mb-6 flex flex-col gap-3 rounded-b-2xl border-t border-border bg-surface px-6 py-4 sm:-mx-10 sm:-mb-10 sm:flex-row sm:items-center sm:justify-between sm:px-10 sm:py-5">
        <div className="order-2 flex items-center justify-between gap-3 sm:order-1">
          {back ? (
            <Button asChild variant="ghost" size="sm">
              <Link href={`/onboarding/scholar/${back}`}>
                <ArrowLeft className="rtl:rotate-180" aria-hidden="true" />
                Back
              </Link>
            </Button>
          ) : (
            <span />
          )}
          {/* Leaving is always safe, and saying so out loud is what makes an
              8-step form survivable on a phone. */}
          <span className="sm:hidden">{finishLater}</span>
        </div>

        <div className="order-1 flex items-center gap-3 sm:order-2">
          <span className="hidden sm:inline-flex">{finishLater}</span>
          <Button
            onClick={onContinue}
            disabled={state === 'saving'}
            size="lg"
            className="w-full sm:w-auto"
          >
            {continueLabel ?? (forward ? 'Save and continue' : 'Save and review')}
            <ArrowRight data-icon="trailing" className="rtl:rotate-180" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * A titled block inside a step. Steps are several groups of fields; giving each
 * group a heading and a rule above it is what makes a long form scannable.
 * `h2`, because the step title is the page's `h1`.
 */
export function FormSection({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('flex flex-col gap-5 border-t border-border pt-8', className)}>
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-lg leading-tight tracking-[-0.01em] text-foreground">
          {title}
        </h2>
        {description && (
          <p className="text-sm leading-relaxed text-pretty text-muted-foreground">{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}

/**
 * Vertical step rail for the wizard's sidebar. Completed steps are navigable;
 * future ones are not. A connector runs between the markers so the eight steps
 * read as one path rather than a list.
 */
export function StepRail({
  current,
  completed,
}: {
  current: StepSlug;
  completed: Record<StepSlug, boolean>;
}) {
  const currentIndex = stepIndex(current);

  return (
    <nav aria-label="Onboarding progress">
      <ol className="flex flex-col">
        {STEPS.map((s, i) => {
          const isDone = completed[s.slug];
          const isCurrent = s.slug === current;
          const isLast = i === STEPS.length - 1;
          // Anything already reached stays reachable; nothing ahead is clickable,
          // so the rail can never imply progress that has not happened.
          const reachable = isDone || i <= currentIndex;

          const inner = (
            <span className="flex items-start gap-3">
              <span
                className={cn(
                  'relative z-[1] grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold transition-colors',
                  isCurrent
                    ? 'border-primary bg-primary text-primary-foreground shadow-sm ring-4 ring-primary/15'
                    : isDone
                      ? 'border-[var(--color-success)] bg-surface text-[var(--success-text)]'
                      : 'border-border-strong bg-surface text-muted-foreground',
                )}
                data-tabular
              >
                {isDone && !isCurrent ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
              </span>
              <span className="flex min-w-0 flex-col pt-0.5">
                <span
                  className={cn(
                    'text-sm',
                    isCurrent ? 'font-semibold text-foreground' : 'text-subtle-foreground',
                  )}
                >
                  {s.title}
                </span>
                {isCurrent && (
                  <span className="text-xs leading-relaxed text-muted-foreground">{s.blurb}</span>
                )}
                {isDone && !isCurrent && <span className="sr-only">(complete)</span>}
              </span>
            </span>
          );

          return (
            <li key={s.slug} className="relative pb-1 last:pb-0">
              {/* The connector. Decorative: order is already carried by the <ol>. */}
              {!isLast && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute start-[1.375rem] top-9 bottom-0 w-px',
                    isDone ? 'bg-[var(--color-success)]/40' : 'bg-border',
                  )}
                />
              )}
              {reachable ? (
                <Link
                  href={`/onboarding/scholar/${s.slug}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={cn(
                    'block rounded-lg px-2 py-2 transition-colors hover:bg-surface-sunken',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]',
                    isCurrent && 'bg-surface-sunken',
                  )}
                >
                  {inner}
                </Link>
              ) : (
                /* No `opacity-60`.
                   Opacity dims the *rendered* colour, so `text-muted-foreground`
                   — which is held to 4.5:1 by tests/unit/contrast.test.ts —
                   arrived on screen at 2.43:1 and failed AA. A contrast token is
                   only worth what the compositing leaves of it.
                   The step already reads as unreachable without it: it is not a
                   link, it carries no hover state, and `aria-disabled` says so to
                   assistive technology. */
                <span className="block px-2 py-2" aria-disabled="true">
                  {inner}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * The compact progress for screens below `lg`, where the rail is hidden.
 *
 * Eight segments — done, current, ahead — plus the step's name. The bar is
 * decorative; the text beside it says the same thing in words.
 */
export function StepProgress({
  current,
  completed,
}: {
  current: StepSlug;
  completed: Record<StepSlug, boolean>;
}) {
  const currentIndex = stepIndex(current);
  const doneCount = STEPS.filter((s) => completed[s.slug]).length;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-xs">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <p className="min-w-0 truncate">
          <span className="font-semibold text-foreground">
            Step {currentIndex + 1} of {STEPS.length}
          </span>
          <span className="text-muted-foreground"> · {STEPS[currentIndex]!.title}</span>
        </p>
        <p className="shrink-0 text-xs text-muted-foreground" data-tabular>
          {doneCount} of {STEPS.length} complete
        </p>
      </div>
      <ol aria-hidden="true" className="grid grid-cols-8 gap-1.5">
        {STEPS.map((s, i) => (
          <li
            key={s.slug}
            className={cn(
              'h-1.5 rounded-full',
              i === currentIndex
                ? 'bg-primary'
                : completed[s.slug]
                  ? 'bg-[var(--color-success)]/70'
                  : 'bg-surface-sunken ring-1 ring-border ring-inset',
            )}
          />
        ))}
      </ol>
    </div>
  );
}
