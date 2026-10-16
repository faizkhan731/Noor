import type { Metadata } from 'next';
import { Suspense } from 'react';

import { SeekerForm } from '@/features/onboarding/components/seeker-form';
import { getAllCities } from '@/features/search/queries';
import { typedNameOrEmpty } from '@/lib/auth/display-name';
import { requireUser } from '@/lib/auth/guards';
import { createClient } from '@/lib/supabase/server';
import { SeekerSteps } from '@/features/onboarding/components/seeker-steps';
import { Skeleton } from '@/shared/ui/skeleton';

export const metadata: Metadata = {
  title: 'About you',
  robots: { index: false, follow: false },
};

export default function SeekerOnboardingPage() {
  return (
    <>
      <SeekerSteps current={1} />

      <div className="mt-8 mb-8 flex flex-col gap-2 border-t border-border pt-8">
        <h1 className="type-h1">A little about you</h1>
        <p className="text-pretty text-subtle-foreground">
          Two questions and a photo. Next we will ask what you are looking for.
        </p>
      </div>

      {/* The identity read is runtime data, so it sits behind a boundary and the
          card around it prerenders. The fallback matches the form's geometry so
          nothing shifts when it resolves. */}
      <Suspense fallback={<FormSkeleton />}>
        <SeekerFormLoader />
      </Suspense>
    </>
  );
}

async function SeekerFormLoader() {
  // Layer two of three. Proxy already redirected signed-out users, but a page
  // must never assume proxy ran (docs/09 §7).
  const ctx = await requireUser('/onboarding/seeker');
  const supabase = await createClient();

  const [{ data: profile }, cities] = await Promise.all([
    supabase
      .from('profiles')
      .select('full_name, phone, city_id, avatar_url')
      .eq('id', ctx.user.id)
      .maybeSingle(),
    getAllCities(500),
  ]);

  return (
    <SeekerForm
      userId={ctx.user.id}
      cities={cities.map((c) => ({ id: c.id, name: c.name, stateName: c.stateName }))}
      initial={{
        // `handle_new_user` seeds the name from OAuth metadata when there is
        // one, otherwise a placeholder (never the email or phone — migration
        // 0041). The placeholder is not offered back as their name.
        fullName: typedNameOrEmpty(profile?.full_name),
        phone: profile?.phone ?? null,
        cityId: profile?.city_id ?? null,
        avatarUrl: profile?.avatar_url ?? null,
      }}
    />
  );
}

function FormSkeleton() {
  return (
    <div className="flex flex-col gap-7" aria-hidden="true">
      <Skeleton className="h-44 w-full rounded-xl sm:h-[10.5rem]" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-12 w-full rounded-lg" />
      </div>
      <div className="grid gap-7 sm:grid-cols-2 sm:gap-5">
        {[0, 1].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        ))}
      </div>
      <Skeleton className="h-13 w-full rounded-lg" />
    </div>
  );
}
