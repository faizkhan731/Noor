import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { CheckCircle2 } from 'lucide-react';

import { getBookingDetail } from '@/features/booking/queries';
import { ReviewForm } from '@/features/reviews/components/review-form';
import { requireUser } from '@/lib/auth/guards';
import { createClient } from '@/lib/supabase/server';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

import { BackLink, EmptyState, HeaderSkeleton } from '../../../_components/work-surface';

export const metadata: Metadata = {
  title: 'Write a review',
  robots: { index: false, follow: false },
};

export default function NewReviewPage(props: PageProps<'/dashboard/reviews/new'>) {
  return (
    <div className="max-w-3xl">
      <Suspense
        fallback={
          <div className="flex flex-col pt-6">
            <HeaderSkeleton />
            <Skeleton className="h-[30rem] w-full rounded-xl" />
          </div>
        }
      >
        <Body searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Body({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const bookingId = Array.isArray(params.booking) ? params.booking[0] : params.booking;
  if (!bookingId) notFound();

  const ctx = await requireUser(`/dashboard/reviews/new?booking=${bookingId}`);
  const detail = await getBookingDetail(bookingId, ctx.user.id);
  if (!detail) notFound();

  const { booking, viewerIsScholar } = detail;

  // Guarded here for a clear message, and independently by RLS and a UNIQUE
  // constraint — the UI is not what keeps reviews honest (PRD H1).
  if (viewerIsScholar) redirect('/dashboard/requests');
  if (booking.status !== 'completed') redirect(`/dashboard/requests/${bookingId}`);

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from('reviews')
    .select('id')
    .eq('booking_id', bookingId)
    .maybeSingle();

  return (
    <>
      <BackLink href={`/dashboard/requests/${bookingId}`}>Back to the enquiry</BackLink>
      <DashboardHeader
        overline={`${booking.serviceName} · ${booking.counterpartyName}`}
        title="Write a review"
        description="Only someone whose booking reached completion can review it, so what you write here carries weight."
      />

      {existing ? (
        <EmptyState
          icon={<CheckCircle2 />}
          tone="success"
          title="You have already reviewed this booking"
          actions={
            <Button asChild variant="neutral">
              <Link href={`/scholars/${booking.counterpartySlug ?? ''}`}>See their profile</Link>
            </Button>
          }
        >
          One review per booking, so that a rating always corresponds to a real engagement.
        </EmptyState>
      ) : (
        <Card>
          <CardContent className="p-6 sm:p-8">
            <ReviewForm
              bookingId={booking.id}
              scholarName={booking.counterpartyName}
              serviceName={booking.serviceName}
            />
          </CardContent>
        </Card>
      )}
    </>
  );
}
