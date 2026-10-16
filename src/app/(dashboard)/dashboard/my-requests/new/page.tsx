import type { Metadata } from 'next';
import { Suspense } from 'react';

import { RequestForm } from '@/features/requests/components/request-form';
import { EMPTY_REQUEST } from '@/features/requests/form-values';
import { getAllCities } from '@/features/search/queries';
import { requireUser } from '@/lib/auth/guards';
import { createClient } from '@/lib/supabase/server';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Card, CardContent } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

import { BackLink } from '../../../_components/work-surface';

export const metadata: Metadata = {
  title: 'Post a request',
  robots: { index: false, follow: false },
};

export default function NewRequestPage() {
  return (
    <div className="max-w-3xl">
      <BackLink href="/dashboard/my-requests">My requests</BackLink>

      <DashboardHeader
        overline="Your needs"
        title="Post a request"
        description="Matching teachers are notified as soon as you post. They see your city, what you need and your budget — never your number, email or address."
      />

      <Card>
        <CardContent className="p-5 sm:p-8">
          <Suspense fallback={<FormSkeleton />}>
            <Composer />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}

async function Composer() {
  const ctx = await requireUser('/dashboard/my-requests/new');
  const supabase = await createClient();

  const [{ data: profile }, cities] = await Promise.all([
    supabase.from('profiles').select('city_id').eq('id', ctx.user.id).maybeSingle(),
    getAllCities(500),
  ]);

  return (
    <RequestForm
      cities={cities.map((c) => ({ id: c.id, name: c.name, stateName: c.stateName }))}
      // Defaulted from their profile: someone posting a second request almost
      // always means the same city as the first.
      initial={{ ...EMPTY_REQUEST, cityId: profile?.city_id?.toString() ?? '' }}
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
      <Skeleton className="h-32 w-full rounded-lg" />
      <Skeleton className="h-13 w-48 rounded-lg" />
    </div>
  );
}
