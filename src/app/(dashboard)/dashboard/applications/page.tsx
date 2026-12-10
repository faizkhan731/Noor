import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowRight, MessageSquare, Send } from 'lucide-react';

import { ReportControl } from '@/features/moderation/components/report-control';
import { WithdrawApplication } from '@/features/requests/components/application-actions';
import { timeAgo } from '@/features/requests/components/request-card';
import { getMyApplications } from '@/features/requests/queries';
import { requireRole } from '@/lib/auth/guards';
import { formatSalaryRange } from '@/lib/format/money';
import { APPLICATION_STATUSES } from '@/config/site';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge, type BadgeProps } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';

import {
  CardStack,
  CardStackSkeleton,
  EmptyState,
  ResultCount,
  StackItem,
} from '../../_components/work-surface';

export const metadata: Metadata = {
  title: 'Applications',
  robots: { index: false, follow: false },
};

export default function ApplicationsPage() {
  return (
    <>
      <DashboardHeader
        overline="Work"
        title="Applications"
        description="Every request you have replied to, and where each one stands."
      >
        <Button asChild variant="neutral">
          <Link href="/dashboard/opportunities">
            Find more work
            <ArrowRight data-icon="trailing" aria-hidden="true" />
          </Link>
        </Button>
      </DashboardHeader>

      <Suspense fallback={<ListSkeleton />}>
        <List />
      </Suspense>
    </>
  );
}

async function List() {
  const ctx = await requireRole('scholar', '/dashboard/applications');
  const applications = await getMyApplications(ctx.user.id);

  if (applications.length === 0) {
    return (
      <EmptyState
        icon={<Send />}
        title="You have not replied to anything yet"
        actions={
          <Button asChild>
            <Link href="/dashboard/opportunities">Browse requests</Link>
          </Button>
        }
      >
        Families post what they need every day. A short, specific reply — what you teach and why you
        suit them — gets read far more often than a general one.
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ResultCount>
        {applications.length} {applications.length === 1 ? 'application' : 'applications'}
      </ResultCount>
      <CardStack>
        {applications.map((a, i) => {
          const meta = APPLICATION_STATUSES[a.status];
          const quote = formatSalaryRange(
            a.quotedAmountMinor,
            a.quotedAmountMinor,
            a.quotedCurrency,
            a.quotedPeriod ?? 'month',
          );

          return (
            <StackItem key={a.id} index={i}>
              <Card>
                <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-display text-lg leading-snug">{a.requestTitle}</h2>
                      <p className="mt-1 text-base text-muted-foreground">
                        Replied {timeAgo(a.createdAt)}
                        {a.quotedAmountMinor !== null && quote ? ` · you quoted ${quote}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Taken off the board by staff (0046). Said once, without a
                          reason — the same thing a closed request tells a teacher. */}
                      {a.requestRemoved && (
                        <Badge variant="neutral" dot>
                          No longer available
                        </Badge>
                      )}
                      <Badge variant={meta.tone as BadgeProps['variant']} dot>
                        {meta.label}
                      </Badge>
                    </div>
                  </div>

                  <blockquote className="line-clamp-3 border-s-2 border-border-strong ps-4 text-base leading-relaxed text-subtle-foreground">
                    {a.pitch}
                  </blockquote>

                  {a.pitchRedacted && (
                    <p className="text-base text-muted-foreground">
                      Contact details were removed from this reply. Your own are shared only if the
                      family sends you an enquiry and you accept it.
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
                    {a.conversationId && (
                      <Button asChild variant="neutral" size="md">
                        <Link href={`/dashboard/messages/${a.conversationId}`}>
                          <MessageSquare aria-hidden="true" />
                          Message {a.counterpartyName}
                        </Link>
                      </Button>
                    )}
                    {a.status === 'sent' && <WithdrawApplication applicationId={a.id} />}
                    {/* The request is reportable from here too, and has to be:
                        the board's detail page 404s once a request is paused,
                        filled or closed, so for every request that is no longer
                        open this is the only place a teacher still sees it.
                        `ms-auto` keeps it apart from the actions on the reply. */}
                    {!a.requestRemoved && (
                      <ReportControl
                        subjectType="request"
                        subjectId={a.requestId}
                        subjectLabel={`“${a.requestTitle}”`}
                        returnTo="/dashboard/applications"
                        className="ms-auto"
                      />
                    )}
                  </div>
                </CardContent>
              </Card>
            </StackItem>
          );
        })}
      </CardStack>
    </div>
  );
}

function ListSkeleton() {
  return <CardStackSkeleton cards={3} />;
}
