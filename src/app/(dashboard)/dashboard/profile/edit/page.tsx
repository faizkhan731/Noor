import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowRight, Check } from 'lucide-react';

import { getMyDraft, stepCompletion } from '@/features/onboarding/queries';
import { STEPS } from '@/features/onboarding/steps';
import { requireRole } from '@/lib/auth/guards';
import { cn } from '@/lib/utils/cn';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Card, CardContent } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

import { StackItem } from '../../../_components/work-surface';

export const metadata: Metadata = {
  title: 'Edit profile',
  robots: { index: false, follow: false },
};

/**
 * A section index, not a second editor.
 *
 * The eight-step wizard at `/onboarding/scholar/[step]` already edits every
 * field, autosaves, and is the thing the completion score is calculated from.
 * Building a separate "edit profile" form would be a second implementation of
 * all of it — and the one that drifted would be the one that silently stopped
 * saving a field.
 *
 * So this page is a map: which sections are done, which are not, and a direct
 * link into each. It is also what makes the wizard usable *after* onboarding,
 * which it never was — the only route in was finishing sign-up.
 */
export default function EditProfilePage() {
  return (
    <>
      <DashboardHeader
        overline="Teacher profile"
        title="Edit profile"
        description="Everything saves as you type. Jump to whichever part you want to change."
      />
      <Suspense fallback={<ListSkeleton />}>
        <Sections />
      </Suspense>
    </>
  );
}

async function Sections() {
  const ctx = await requireRole('scholar', '/dashboard/profile/edit');
  const draft = await getMyDraft(ctx.user.id);
  const done = stepCompletion(draft);
  const complete = STEPS.filter((step) => done[step.slug]).length;

  return (
    <>
      {/*
        The one number a scholar came here for.

        This page has no empty state — `STEPS` is a constant, so it always renders
        eight cards — but it had no summary either, so "how far am I" could only be
        answered by counting ticks. `role="status"` because it changes as sections are
        finished elsewhere in the wizard.
      */}
      <div className="mb-6 flex flex-col gap-3 rounded-xl border border-border bg-surface p-5 shadow-xs">
        <p className="text-base text-muted-foreground" role="status">
          {complete === STEPS.length ? (
            <>All {STEPS.length} sections are complete. Anything you change saves as you type.</>
          ) : (
            <>
              <span className="font-medium text-foreground">
                {complete} of {STEPS.length} sections complete
              </span>{' '}
              — a fuller profile is ranked higher and gets more enquiries.
            </>
          )}
        </p>
        <div aria-hidden="true" className="flex gap-1.5">
          {STEPS.map((step) => (
            <span
              key={step.slug}
              className={cn(
                'h-1.5 flex-1 rounded-full',
                done[step.slug] ? 'bg-primary' : 'bg-surface-sunken ring-1 ring-border ring-inset',
              )}
            />
          ))}
        </div>
      </div>

      <ul className="grid gap-4 sm:grid-cols-2">
        {STEPS.map((step) => {
          const stepComplete = done[step.slug];
          return (
            <StackItem key={step.slug} index={STEPS.indexOf(step)} className="h-full">
              <Card interactive="subtle" className="h-full">
                <CardContent className="flex h-full items-start gap-4 p-5">
                  <span
                    className={cn(
                      'grid size-9 shrink-0 place-items-center rounded-full text-base font-semibold',
                      stepComplete
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-surface-sunken text-muted-foreground',
                    )}
                  >
                    {stepComplete ? (
                      <>
                        <Check className="size-4" aria-hidden="true" />
                        {/* The tick is the only signal that this section is done,
                          and an icon is not text. */}
                        <span className="sr-only">Complete</span>
                      </>
                    ) : (
                      <span aria-hidden="true">{STEPS.indexOf(step) + 1}</span>
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <h2 className="font-medium">
                      <Link
                        href={`/onboarding/scholar/${step.slug}`}
                        className="after:absolute after:inset-0 after:content-['']"
                      >
                        {step.title}
                      </Link>
                    </h2>
                    <p className="mt-1 text-base leading-relaxed text-muted-foreground">
                      {step.blurb}
                    </p>
                  </div>

                  <ArrowRight
                    className="mt-1 size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </CardContent>
              </Card>
            </StackItem>
          );
        })}
      </ul>
    </>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-20 rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
