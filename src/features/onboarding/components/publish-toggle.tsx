'use client';

import Link from 'next/link';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useState, useTransition } from 'react';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { cn } from '@/lib/utils/cn';
import { Button } from '@/shared/ui/button';
import { setListed } from '../actions';
import { PUBLISH_THRESHOLD } from '../steps';

/**
 * Publish and unlist.
 *
 * Unlisting is instant, self-serve, and asks no questions (PRD TS-7). A scholar
 * who wants to stop being contacted — because of harassment, a family
 * situation, or simply enough work — must not have to justify it to us or wait
 * on an admin.
 */
export function PublishToggle({
  listed,
  completionScore,
  slug,
}: {
  listed: boolean;
  completionScore: number;
  slug: string | null;
}) {
  // `router.refresh()` on Next 16.2.12 intermittently never commits, which used
  // to leave the change invisible with the control disabled. See
  // `shared/navigation/resilient-router.ts`.
  const { refresh } = useResilientRefresh(listed);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const canPublish = completionScore >= PUBLISH_THRESHOLD;

  const submit = (next: boolean) =>
    startTransition(async () => {
      setError(null);
      const result = await setListed({ listed: next });
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      refresh();
    });

  return (
    <div
      className={cn(
        'flex flex-col gap-5 rounded-2xl border bg-surface p-6 shadow-sm',
        listed ? 'border-[var(--color-success)]/40' : 'border-border',
      )}
    >
      <div className="flex items-start gap-4">
        <span
          aria-hidden="true"
          className={cn(
            'grid size-11 shrink-0 place-items-center rounded-xl ring-1 ring-inset',
            listed
              ? 'bg-[var(--color-success)]/12 text-[var(--success-text)] ring-[var(--color-success)]/25'
              : 'bg-surface-sunken text-muted-foreground ring-border',
          )}
        >
          {listed ? <Eye className="size-5" /> : <EyeOff className="size-5" />}
        </span>
        <div className="flex-1">
          <p className="font-display text-lg leading-tight">
            {listed ? 'Your profile is live' : 'Your profile is hidden'}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {listed ? (
              <>
                Families can find you in search and send enquiries. You can hide it again at any
                moment — instantly, and without asking anyone.
              </>
            ) : canPublish ? (
              'Nobody can find you yet. Publishing puts you in search results straight away.'
            ) : (
              `Your profile needs to be ${PUBLISH_THRESHOLD}% complete before it can go live. It is at ${completionScore}%.`
            )}
          </p>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-[var(--danger-text)]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {listed ? (
          <>
            <Button variant="outline" disabled={pending} onClick={() => submit(false)}>
              {pending ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <EyeOff aria-hidden="true" />
              )}
              Hide my profile
            </Button>
            {slug && (
              <Button asChild variant="ghost">
                <Link href={`/scholars/${slug}`}>View as a visitor</Link>
              </Button>
            )}
          </>
        ) : (
          <Button disabled={pending || !canPublish} onClick={() => submit(true)}>
            {pending ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Eye aria-hidden="true" />
            )}
            Publish my profile
          </Button>
        )}
      </div>
    </div>
  );
}
