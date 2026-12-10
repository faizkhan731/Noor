import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ExternalLink, PenLine, Star } from 'lucide-react';

import { ReplyForm } from '@/features/reviews/components/reply-form';
import {
  getReceivedReviews,
  getSeekerReviewWork,
  type ReceivedReview,
  type ReviewInvite,
  type WrittenReview,
} from '@/features/reviews/queries';
import { timeAgo } from '@/features/requests/components/request-card';
import { requireUser } from '@/lib/auth/guards';
import { createClient } from '@/lib/supabase/server';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { StarRating } from '@/shared/ui/star-rating';

import {
  CardStack,
  CardStackSkeleton,
  EmptyState,
  HeaderSkeleton,
  PanelHeading,
  StackItem,
} from '../../_components/work-surface';

export const metadata: Metadata = {
  title: 'Reviews',
  robots: { index: false, follow: false },
};

/**
 * The reviews rail (docs/10 §1 and §2 — P0 on the scholar side).
 *
 * **This route did not exist**, and three things depended on it:
 *
 *   - `docs/10` §1 lists `/reviews` in the scholar dashboard: "Received reviews +
 *     reply".
 *   - `replyToReview` has been a complete, correct, audited action since M6 with
 *     **zero call sites**, while `profile-sections.tsx` already renders
 *     `scholarReply` — so the public profile could display a reply that nothing in
 *     the product was capable of writing.
 *   - the review notification pointed here and 404'd for every review ever sent
 *     (fixed in the Critical pass by pointing at the public anchor; now pointed
 *     back here, because this is where the reply is written).
 *
 * One route, both sides, because both sides of a review are the same object seen
 * from two ends. Which sections render is decided by whether the account has a
 * teacher profile — a database fact — rather than by the role claim, so a scholar
 * who is also a seeker (or a scholar later granted `moderator`) keeps both halves.
 */
export default function ReviewsPage() {
  return (
    <Suspense fallback={<ReviewsSkeleton />}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  const ctx = await requireUser('/dashboard/reviews');
  const supabase = await createClient();

  // Whether this account teaches, from `scholars` rather than from the role
  // claim. `scholars_public_read` lets the owner read their own row at any
  // listing status, so a draft profile counts.
  const { data: scholarRow } = await supabase
    .from('scholars')
    .select('slug')
    .eq('id', ctx.user.id)
    .maybeSingle();

  const isTeacher = Boolean(scholarRow);

  const [received, seeker] = await Promise.all([
    isTeacher ? getReceivedReviews(ctx.user.id) : Promise.resolve([] as ReceivedReview[]),
    getSeekerReviewWork(ctx.user.id),
  ]);

  const awaitingReply = received.filter((r) => !r.scholarReply).length;
  const nothingAtAll =
    received.length === 0 && seeker.toWrite.length === 0 && seeker.written.length === 0;

  return (
    <>
      <DashboardHeader
        overline={isTeacher ? 'Your reputation' : 'Your needs'}
        title="Reviews"
        description={
          isTeacher
            ? 'Every review on Noor comes from an engagement the platform saw through to completion. You may add one public reply to each — and you can never change the rating or the words, which is what makes a reply worth reading.'
            : 'Reviews you can write, and the ones you have written. Only a completed engagement can be reviewed, so what you write here carries weight.'
        }
      >
        {isTeacher && received.length > 0 && (
          <Badge variant={awaitingReply > 0 ? 'primary' : 'neutral'}>
            {received.length} received
            {awaitingReply > 0 ? ` · ${awaitingReply} unanswered` : ''}
          </Badge>
        )}
      </DashboardHeader>

      <div className="flex flex-col gap-10">
        {nothingAtAll ? (
          <EmptyAll isTeacher={isTeacher} />
        ) : (
          <>
            {isTeacher && (
              <section aria-labelledby="received-heading" className="flex flex-col gap-4">
                <PanelHeading
                  id="received-heading"
                  title="Reviews of you"
                  count={received.length}
                />
                {received.length === 0 ? (
                  <NoReceived slug={scholarRow?.slug ?? null} />
                ) : (
                  <CardStack className="gap-4">
                    {received.map((review, i) => (
                      <StackItem key={review.id} index={i}>
                        <ReceivedCard review={review} />
                      </StackItem>
                    ))}
                  </CardStack>
                )}
              </section>
            )}

            {seeker.toWrite.length > 0 && (
              <section aria-labelledby="towrite-heading" className="flex flex-col gap-4">
                <PanelHeading
                  id="towrite-heading"
                  title="Reviews you can write"
                  description={
                    <>
                      {seeker.toWrite.length} completed{' '}
                      {seeker.toWrite.length === 1 ? 'engagement' : 'engagements'} with no review
                      yet. Yours is what the next family reads.
                    </>
                  }
                />
                <ul className="grid gap-4 lg:grid-cols-2">
                  {seeker.toWrite.map((invite, i) => (
                    <StackItem key={invite.bookingId} index={i} className="h-full">
                      <InviteCard invite={invite} />
                    </StackItem>
                  ))}
                </ul>
              </section>
            )}

            {seeker.written.length > 0 && (
              <section aria-labelledby="written-heading" className="flex flex-col gap-4">
                <PanelHeading
                  id="written-heading"
                  title="Reviews you have written"
                  count={seeker.written.length}
                />
                <CardStack className="gap-4">
                  {seeker.written.map((review, i) => (
                    <StackItem key={review.id} index={i}>
                      <WrittenCard review={review} />
                    </StackItem>
                  ))}
                </CardStack>
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
}

function ReceivedCard({ review }: { review: ReceivedReview }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Through StarRating, which carries the number as real text in a
                sr-only span. An `aria-label` on a `<div>` is silently discarded
                and this exact bug shipped three times. */}
            <StarRating value={review.rating} starClassName="size-4" />
            <span className="text-base font-medium">{review.authorName}</span>
            <Badge variant="neutral">Verified engagement</Badge>
          </div>
          <span className="text-sm text-muted-foreground">{timeAgo(review.createdAt)}</span>
        </div>

        {(review.title || review.body) && (
          <div className="flex flex-col gap-1.5">
            {review.title && <p className="font-display text-lg leading-snug">{review.title}</p>}
            {review.body && (
              <p className="text-base leading-relaxed text-subtle-foreground">{review.body}</p>
            )}
          </div>
        )}

        {review.dimensions.length > 0 && (
          <dl className="flex flex-wrap gap-x-5 gap-y-1.5">
            {review.dimensions.map((d) => (
              // `dt` before `dd`, which HTML requires within each group.
              <div key={d.label} className="flex items-center gap-1.5">
                <dt className="text-base text-muted-foreground">{d.label}</dt>
                <dd>
                  <StarRating value={d.value} starClassName="size-3" />
                </dd>
              </div>
            ))}
          </dl>
        )}

        {review.scholarReply ? (
          <div className="rounded-lg border-s-2 border-primary bg-tint p-4">
            <p className="text-base font-semibold text-primary-subtle-foreground">
              Your reply{review.repliedAt ? ` · ${timeAgo(review.repliedAt)}` : ''}
            </p>
            <p className="mt-1 text-base text-subtle-foreground">{review.scholarReply}</p>
          </div>
        ) : (
          <div className="flex flex-wrap items-start gap-3 border-t border-border pt-4">
            <ReplyForm reviewId={review.id} authorName={review.authorName} />
          </div>
        )}

        {review.scholarSlug && (
          <div>
            <Button asChild variant="ghost" size="md" className="-ms-3">
              {/* A plain <a> for a hash URL: see isHashHref in config/nav.ts. */}
              <a href={`/scholars/${review.scholarSlug}#reviews`}>
                See it on your profile
                <ExternalLink aria-hidden="true" />
              </a>
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function InviteCard({ invite }: { invite: ReviewInvite }) {
  return (
    <Card interactive="subtle" className="h-full">
      <CardContent className="flex h-full flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-sm text-muted-foreground">{invite.reference}</span>
          {invite.completedAt && (
            <span className="text-sm text-muted-foreground">
              completed {timeAgo(invite.completedAt)}
            </span>
          )}
        </div>
        <p className="font-display text-lg leading-snug">
          {invite.scholarName}
          <span className="block font-sans text-base text-muted-foreground">
            {invite.serviceName}
          </span>
        </p>
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <Button asChild size="md">
            <Link href={`/dashboard/reviews/new?booking=${invite.bookingId}`}>
              <PenLine aria-hidden="true" />
              Write a review
            </Link>
          </Button>
          <Button asChild variant="ghost" size="md">
            <Link href={`/dashboard/requests/${invite.bookingId}`}>See the engagement</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function WrittenCard({ review }: { review: WrittenReview }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StarRating value={review.rating} starClassName="size-4" />
            <span className="text-base">
              on <span className="font-medium">{review.scholarName}</span>
            </span>
          </div>
          <span className="text-sm text-muted-foreground">{timeAgo(review.createdAt)}</span>
        </div>

        {review.title && <p className="font-medium">{review.title}</p>}
        {review.body && (
          <p className="text-base leading-relaxed text-subtle-foreground">{review.body}</p>
        )}

        {review.scholarReply && (
          <div className="rounded-lg border-s-2 border-primary bg-tint p-4">
            <p className="text-base font-semibold text-primary-subtle-foreground">
              Reply from {review.scholarName}
            </p>
            <p className="mt-1 text-base text-subtle-foreground">{review.scholarReply}</p>
          </div>
        )}

        <p className="text-base text-muted-foreground">
          Published on their profile and permanent. Neither of you can edit it — the database
          refuses, which is what a rating is worth.
        </p>

        {review.scholarSlug && (
          <div>
            <Button asChild variant="ghost" size="md" className="-ms-3">
              {/* A plain <a> for a hash URL: see isHashHref in config/nav.ts. */}
              <a href={`/scholars/${review.scholarSlug}#reviews`}>
                See it on their profile
                <ExternalLink aria-hidden="true" />
              </a>
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function NoReceived({ slug }: { slug: string | null }) {
  return (
    <EmptyState
      compact
      icon={<Star />}
      title="No reviews yet"
      actions={
        <>
          <Button asChild variant="neutral" size="md">
            <Link href="/dashboard/requests">Your enquiries</Link>
          </Button>
          {slug && (
            <Button asChild variant="ghost" size="md">
              {/* A plain <a> for a hash URL: see isHashHref in config/nav.ts. */}
              <a href={`/scholars/${slug}#reviews`}>See your public profile</a>
            </Button>
          )}
        </>
      }
    >
      A review on Noor can only be written by someone whose engagement the platform saw through to
      completion, so a new profile has none — and that is the honest state rather than a gap filled
      with anything else. Mark an engagement complete when it finishes and the family is invited to
      write one.
    </EmptyState>
  );
}

function EmptyAll({ isTeacher }: { isTeacher: boolean }) {
  return (
    <EmptyState
      icon={<Star />}
      title="Nothing to review, and nothing yet written about you"
      actions={
        <>
          <Button asChild>
            <Link href={isTeacher ? '/dashboard/requests' : '/scholars'}>
              {isTeacher ? 'Your enquiries' : 'Find a teacher'}
            </Link>
          </Button>
          {!isTeacher && (
            <Button asChild variant="neutral">
              <Link href="/dashboard/requests">Your enquiries</Link>
            </Button>
          )}
        </>
      }
    >
      {isTeacher
        ? 'Reviews arrive after an engagement is marked complete. Until then this page stays empty on purpose — Noor has no other way to produce one, which is why a rating here means something.'
        : 'A review can only follow an engagement that reached completion. Find a teacher, send an enquiry, and this page fills itself in when the work is done.'}
    </EmptyState>
  );
}

function ReviewsSkeleton() {
  return (
    <div className="flex flex-col">
      <HeaderSkeleton />
      <div className="flex flex-col gap-4">
        <Skeleton className="h-6 w-48" />
        <CardStackSkeleton cards={3} />
      </div>
    </div>
  );
}
