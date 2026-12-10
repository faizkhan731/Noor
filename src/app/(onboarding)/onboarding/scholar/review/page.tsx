import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Check } from 'lucide-react';

import { CompletionMeter } from '@/features/onboarding/components/completion-meter';
import { PublishToggle } from '@/features/onboarding/components/publish-toggle';
import { getMyDraft, stepCompletion } from '@/features/onboarding/queries';
import { STEPS } from '@/features/onboarding/steps';
import { requireRole } from '@/lib/auth/guards';
import { WizardHeader } from '@/features/onboarding/components/wizard-header';
import { cn } from '@/lib/utils/cn';
import { Eyebrow } from '@/shared/layout/section';
import { Enter } from '@/shared/motion/enter';
import { Container } from '@/shared/layout/container';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

export const metadata: Metadata = {
  title: 'Review your profile',
  robots: { index: false, follow: false },
};

export default function ReviewPage() {
  return (
    <div className="min-h-dvh bg-background">
      <WizardHeader promise={false} />

      {/* Same landmark fix as the wizard steps — see the comment there. */}
      <main id="main" className="bg-background">
        <Container className="py-10 sm:py-14">
          <Suspense fallback={<ReviewSkeleton />}>
            <ReviewBody />
          </Suspense>
        </Container>
      </main>
    </div>
  );
}

async function ReviewBody() {
  const ctx = await requireRole('scholar', '/onboarding/scholar/review');
  const draft = await getMyDraft(ctx.user.id);
  const completed = stepCompletion(draft);

  const doneCount = STEPS.filter((s) => completed[s.slug]).length;

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col items-center gap-3 text-center">
        <Enter>
          <Eyebrow>Review and publish</Eyebrow>
        </Enter>
        <Enter as="h1" lcp step={1} className="type-display-lg">
          Almost there
        </Enter>
        <Enter step={2}>
          <p className="mx-auto type-lede max-w-prose text-pretty text-subtle-foreground">
            Here is what families will see. Nothing is public until you publish, and you can hide it
            again at any time.
          </p>
        </Enter>
      </div>

      <Enter step={3} className="grid items-start gap-6 lg:grid-cols-[1fr_24rem] lg:gap-8">
        <section
          aria-labelledby="checklist-title"
          className="rounded-2xl border border-border bg-surface shadow-sm"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
            <h2 id="checklist-title" className="font-display text-lg leading-tight">
              Your eight steps
            </h2>
            <span className="text-sm text-muted-foreground" data-tabular>
              {doneCount} of {STEPS.length} complete
            </span>
          </div>
          <ol className="divide-y divide-border">
            {STEPS.map((s, i) => {
              const done = completed[s.slug];
              return (
                <li key={s.slug} className="flex items-center gap-4 px-5 py-4 sm:px-6">
                  <span
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold ring-1 ring-inset',
                      done
                        ? 'bg-[var(--color-success)]/12 text-[var(--success-text)] ring-[var(--color-success)]/25'
                        : 'bg-surface-sunken text-muted-foreground ring-border',
                    )}
                    data-tabular
                  >
                    {done ? <Check className="size-4" aria-hidden="true" /> : i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{s.title}</p>
                    <p className="text-xs text-muted-foreground">{done ? 'Complete' : s.blurb}</p>
                  </div>
                  <Button asChild variant={done ? 'ghost' : 'outline'} size="sm">
                    <Link href={`/onboarding/scholar/${s.slug}`}>
                      {done ? 'Edit' : 'Add'}
                      <span className="sr-only"> {s.title}</span>
                    </Link>
                  </Button>
                </li>
              );
            })}
          </ol>
        </section>

        <div className="flex flex-col gap-6 lg:sticky lg:top-24">
          <CompletionMeter draft={draft} />

          <PublishToggle
            listed={draft.status === 'listed'}
            completionScore={draft.completionScore}
            slug={draft.slug}
          />

          <Button asChild variant="ghost" className="self-center">
            <Link href="/dashboard">Go to my dashboard</Link>
          </Button>
        </div>
      </Enter>
    </div>
  );
}

/** Mirrors the resolved page: centred heading, checklist beside the meter. */
function ReviewSkeleton() {
  return (
    <div className="flex flex-col gap-10" aria-hidden="true">
      <div className="flex flex-col items-center gap-3">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-12 w-72 max-w-full" />
        <Skeleton className="h-5 w-[32rem] max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_24rem] lg:gap-8">
        <Skeleton className="h-[34rem] w-full rounded-2xl" />
        <div className="flex flex-col gap-6">
          <Skeleton className="h-44 w-full rounded-2xl" />
          <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
