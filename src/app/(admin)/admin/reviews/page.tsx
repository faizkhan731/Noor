import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Star } from 'lucide-react';

import { ReviewActions } from '@/features/moderation/components/review-actions';
import { listReviews } from '@/features/admin/queries';
import { timeAgo } from '@/features/requests/components/request-card';
import { requireStaff } from '@/lib/auth/guards';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { StarRating } from '@/shared/ui/star-rating';

import {
  EmptyState,
  ResultCount,
  Row,
  RowList,
  RowListSkeleton,
} from '../../../(dashboard)/_components/work-surface';

export const metadata: Metadata = {
  title: 'Reviews',
  robots: { index: false, follow: false },
};

/**
 * Review moderation.
 *
 * Every review here is already tied to a completed booking — the RLS insert
 * policy re-checks that, so a review with no engagement behind it is
 * structurally impossible (migration 0004). What is left to moderate is
 * content, not authenticity.
 */
export default function AdminReviewsPage() {
  return (
    <>
      <DashboardHeader
        overline="Manage"
        title="Reviews"
        description="Every review is tied to a completed engagement, so what is left to judge is the wording. Hidden reviews stop counting towards a rating."
      />
      <Suspense fallback={<ListSkeleton />}>
        <List />
      </Suspense>
    </>
  );
}

async function List() {
  await requireStaff('/admin/reviews');
  const reviews = await listReviews();

  if (reviews.length === 0) {
    // B8: an arch motif and a next action, rather than one line of text. The
    // next action here is the reason the list is empty — no completed
    // engagement means no review is even possible.
    return (
      <EmptyState
        icon={<Star />}
        title="No reviews written yet"
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/admin/bookings?status=completed">See completed engagements</Link>
            </Button>
            <Button asChild variant="ghost">
              <Link href="/admin/reports">Check the moderation queue</Link>
            </Button>
          </>
        }
      >
        A review can only follow an engagement the platform saw through to completion — the RLS
        insert policy re-checks it — so an empty list here usually means the funnel has not produced
        a completed booking, not that reviews are broken.
      </EmptyState>
    );
  }

  const hidden = reviews.filter((r) => r.isHidden).length;

  return (
    <div className="flex flex-col gap-4">
      <ResultCount>
        {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}
        {hidden > 0 && ` · ${hidden} hidden`}
      </ResultCount>
      <RowList>
        {reviews.map((r, i) => (
          // `id` so a report about this review can link straight to it.
          <Row
            key={r.id}
            id={`review-${r.id}`}
            index={i}
            className="flex scroll-mt-24 flex-col gap-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                {/* Ratings go through StarRating, which carries the number as
                    real text in a sr-only span. An aria-label on a div is
                    silently discarded — this shipped three times. */}
                <StarRating value={r.rating} />
                {r.scholarSlug && (
                  <Link
                    href={`/scholars/${r.scholarSlug}`}
                    prefetch={false}
                    className="font-mono text-xs text-primary underline-offset-4 hover:underline"
                  >
                    {r.scholarSlug}
                  </Link>
                )}
                {r.isHidden && (
                  <Badge variant="danger" size="sm" dot>
                    hidden
                  </Badge>
                )}
              </div>
              <span className="text-xs text-muted-foreground">{timeAgo(r.createdAt)}</span>
            </div>

            {r.title && <p className="font-medium">{r.title}</p>}
            {r.body && (
              <p className="max-w-prose text-sm leading-relaxed text-subtle-foreground">{r.body}</p>
            )}
            {r.hiddenReason && (
              <p className="text-xs text-muted-foreground">Hidden: {r.hiddenReason}</p>
            )}

            <div className="flex items-center gap-2">
              <ReviewActions reviewId={r.id} hidden={r.isHidden} />
            </div>
          </Row>
        ))}
      </RowList>
    </div>
  );
}

function ListSkeleton() {
  return <RowListSkeleton rows={6} />;
}
