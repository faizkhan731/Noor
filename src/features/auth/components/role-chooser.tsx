'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { ArrowRight, Check, GraduationCap, Loader2, Search } from 'lucide-react';

import { selectRole } from '../actions';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils/cn';
import { useResilientRouter } from '@/shared/navigation/resilient-router';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { CardIcon } from '@/shared/ui/card';

/**
 * Teacher first.
 *
 * The order here matches `/join`, and both put teaching first — supply is the
 * scarce side of this marketplace, and a directory with no teachers in it is
 * not useful to a single seeker.
 */
const CHOICES = [
  {
    value: 'scholar' as const,
    icon: GraduationCap,
    title: 'I want to teach',
    body: 'Hafiz, Maulana, Imam, Mufti or Qur’an teacher. Build a profile, get verified, and see what families near you are asking for.',
    /** The shape of what comes next, from `features/onboarding/steps.ts`. */
    next: '8 short steps · saves as you go',
  },
  {
    value: 'seeker' as const,
    icon: Search,
    title: 'I want to learn or hire',
    body: 'Search verified teachers, or post what you need and let them come to you.',
    next: '2 short steps',
  },
];

export function RoleChooser({
  next,
  /** Intent carried from `/join`, which decides only the pre-selection. */
  initial = 'scholar',
}: {
  next?: string;
  initial?: 'seeker' | 'scholar';
}) {
  const router = useRouter();
  // Push and replace go through the guarded navigator: a programmatic
  // navigation on Next 16.2.12 sometimes never commits, which would leave the
  // reader on the form they just submitted with no sign anything happened.
  // See `shared/navigation/resilient-router.ts`.
  const nav = useResilientRouter();
  const [choice, setChoice] = useState<'seeker' | 'scholar'>(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-6">
      <fieldset>
        <legend className="sr-only">What brings you to Noor?</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {CHOICES.map((c) => {
            const selected = choice === c.value;
            return (
              <label
                key={c.value}
                className={cn(
                  // The whole card is the hit target; the radio inside is real
                  // but visually hidden, so the focus ring is drawn here.
                  'relative flex lift press min-h-11 cursor-pointer flex-col gap-4 rounded-xl border p-6 sm:p-7',
                  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus-ring)]',
                  // Selection changes the silhouette (ring) and adds a filled
                  // tick, so it never rests on colour alone (WCAG 1.4.1).
                  selected
                    ? 'border-primary bg-primary-subtle shadow-md ring-2 ring-primary'
                    : 'border-input-border bg-surface shadow-xs hover:edge-gold',
                )}
              >
                <input
                  type="radio"
                  name="role"
                  value={c.value}
                  checked={selected}
                  onChange={() => setChoice(c.value)}
                  className="sr-only"
                />
                <span className="flex items-start justify-between gap-3">
                  <CardIcon className={cn(selected && 'bg-primary text-primary-foreground')}>
                    <c.icon />
                  </CardIcon>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-7 shrink-0 place-items-center rounded-full border transition-colors',
                      selected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-input-border bg-surface',
                    )}
                  >
                    {selected && <Check className="size-3.5" strokeWidth={3} />}
                  </span>
                </span>
                <span className="flex flex-col gap-1.5">
                  <span className="font-display text-2xl leading-tight tracking-[-0.01em] text-heading">
                    {c.title}
                  </span>
                  <span className="text-base leading-relaxed text-subtle-foreground">{c.body}</span>
                </span>
                <span className="mt-auto pt-1">
                  <Badge variant={selected ? 'primary' : 'neutral'} size="sm">
                    {c.next}
                  </Badge>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-[var(--danger-text)]">
          {error}
        </p>
      )}

      <Button
        size="lg"
        className="w-full"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const result = await selectRole({ role: choice, next });
            if (!result.ok) {
              setError(result.error.message);
              return;
            }
            // A new role only lands in the JWT at the next token refresh. Force
            // one now, or the very next guard still sees the old claim and
            // bounces the user straight back here.
            if (result.data.needsSessionRefresh) {
              await createClient().auth.refreshSession();
            }
            router.refresh();
            nav.replace(result.data.redirectTo);
          })
        }
      >
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
        {pending ? 'Saving…' : 'Continue'}
        {!pending && (
          <ArrowRight data-icon="trailing" className="rtl:rotate-180" aria-hidden="true" />
        )}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        You can do both later — this only decides where we take you next.
      </p>
    </div>
  );
}
