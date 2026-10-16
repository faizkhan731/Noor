import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';

import { RequestForm } from '@/features/requests/components/request-form';
import { EMPTY_REQUEST } from '@/features/requests/form-values';
import { getAllCities } from '@/features/search/queries';
import { requireUser } from '@/lib/auth/guards';
import { createClient } from '@/lib/supabase/server';
import { SeekerSteps } from '@/features/onboarding/components/seeker-steps';
import { Skeleton } from '@/shared/ui/skeleton';

export const metadata: Metadata = {
  title: 'What do you need?',
  robots: { index: false, follow: false },
};

/**
 * Step two: the first request.
 *
 * Skippable, and the skip link is not hidden. Plenty of people want to browse
 * before committing to a public post, and a mandatory step here would push them
 * into writing a placeholder request that wastes a scholar's reply.
 */
export default function SeekerRequestPage() {
  return (
    <>
      <SeekerSteps current={2} />

      <div className="mt-8 mb-8 flex flex-col gap-2 border-t border-border pt-8">
        <h1 className="type-h1">What are you looking for?</h1>
        <p className="text-pretty text-subtle-foreground">
          Post it once and teachers who match will come to you. You can also skip this and search
          the directory yourself.
        </p>
      </div>

      <Suspense fallback={<FormSkeleton />}>
        <ComposerLoader />
      </Suspense>

      <p className="mt-8 border-t border-border pt-6 text-center text-sm text-muted-foreground">
        Not ready to post?{' '}
        <Link
          href="/scholars"
          className="rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
        >
          Skip — I would rather search myself
        </Link>
      </p>
    </>
  );
}

async function ComposerLoader() {
  const ctx = await requireUser('/onboarding/seeker/request');
  const supabase = await createClient();

  const [{ data: profile }, cities] = await Promise.all([
    supabase.from('profiles').select('city_id').eq('id', ctx.user.id).maybeSingle(),
    getAllCities(500),
  ]);

  return (
    <RequestForm
      cities={cities.map((c) => ({ id: c.id, name: c.name, stateName: c.stateName }))}
      // Pre-filled from the city they just gave us. Asking the same question
      // twice on consecutive screens reads as a form that is not paying
      // attention.
      initial={{ ...EMPTY_REQUEST, cityId: profile?.city_id?.toString() ?? '' }}
      submitLabel="Post my request"
    />
  );
}

function FormSkeleton() {
  return (
    <div className="flex flex-col gap-7">
      <Skeleton className="h-12 w-full rounded-lg" />
      <div className="grid gap-2.5 sm:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-16 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-2.5 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-16 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-32 w-full rounded-lg" />
      <Skeleton className="h-13 w-48 rounded-lg" />
    </div>
  );
}
