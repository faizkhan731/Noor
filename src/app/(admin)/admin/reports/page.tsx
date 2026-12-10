import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';

import { ReportActions } from '@/features/moderation/components/report-actions';
import { getOpenReports } from '@/features/moderation/queries';
import { requireStaff } from '@/lib/auth/guards';
import { formatDayShort } from '@/lib/format/date';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';

import {
  CardStack,
  CardStackSkeleton,
  EmptyState,
  HeaderSkeleton,
  StackItem,
} from '../../../(dashboard)/_components/work-surface';

export const metadata: Metadata = {
  title: 'Moderation',
  robots: { index: false, follow: false },
};

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col">
          <HeaderSkeleton />
          <CardStackSkeleton cards={3} />
        </div>
      }
    >
      <Reports />
    </Suspense>
  );
}

async function Reports() {
  const ctx = await requireStaff('/admin/reports');

  /*
   * No `is_safeguarding` filter here on purpose.
   *
   * The partition is enforced by RLS: a moderator's query simply does not
   * return those rows, and `resolve_report()` refuses them a second time. If
   * this page filtered in application code, the partition would be a UI
   * convention — one forgotten `.eq()` away from exposing a child-safety
   * report to someone who should not see it (docs/03 UF-7).
   */
  const items = await getOpenReports();
  const safeguarding = items.filter((r) => r.isSafeguarding).length;

  return (
    <>
      <DashboardHeader
        overline="Trust & safety"
        title="Moderation"
        description={
          ctx.role === 'moderator'
            ? 'Open reports, oldest first. Safeguarding reports are handled by admins and are not shown here.'
            : 'Open reports raised on profiles, reviews, messages, enquiries and requests, oldest first.'
        }
      >
        <Badge variant="neutral" size="lg">
          {items.length} open
        </Badge>
        {safeguarding > 0 && (
          <Badge variant="danger" size="lg" dot>
            {safeguarding} safeguarding
          </Badge>
        )}
      </DashboardHeader>

      {items.length === 0 ? (
        /*
          B8 asks for "an illustrated arch motif and a next action". This used to
          be fifty-two characters and a tick — which on the queue that exists to
          protect children reads as "we have nothing for you" rather than as
          "here is where to look next". A cleared queue is the state a moderator
          sees most often, so it is the state most worth designing.
        */
        <EmptyState
          icon={<CheckCircle2 />}
          tone="success"
          title="Nothing waiting"
          actions={
            <>
              <Button asChild variant="neutral">
                <Link href="/admin/messages">Check the contact inbox</Link>
              </Button>
              <Button asChild variant="ghost">
                <Link href="/admin/audit?action=report">See past decisions</Link>
              </Button>
            </>
          }
        >
          No open reports. Anyone signed in can raise one from a profile, a review, a message, an
          enquiry or a request, and it lands here the moment they do — with safeguarding reports
          routed to admins from the reporter&rsquo;s own choice of reason, not from a moderator
          noticing later.
        </EmptyState>
      ) : (
        <CardStack>
          {items.map((report, i) => (
            <StackItem key={report.id} index={i}>
              <Card
                className={report.isSafeguarding ? 'border-[var(--color-danger)]/35' : undefined}
              >
                <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-medium capitalize">
                          {report.subjectType} · {report.reason.replace(/_/g, ' ')}
                        </h2>
                        {report.isSafeguarding && (
                          <Badge size="lg" variant="danger">
                            <ShieldAlert className="size-3" aria-hidden="true" />
                            Safeguarding
                          </Badge>
                        )}
                      </div>
                      {/* The subject by name, with a way to go and look at it. The
                          uuid stays, smaller, because it is what a support thread
                          or the audit log will quote. */}
                      <p className="mt-1.5 text-sm break-words">
                        {report.subject.href ? (
                          <Link
                            href={report.subject.href}
                            prefetch={false}
                            className="font-medium text-primary underline-offset-4 hover:underline"
                          >
                            {report.subject.label}
                          </Link>
                        ) : (
                          <span className="font-medium text-subtle-foreground">
                            {report.subject.label}
                          </span>
                        )}
                        {report.subject.detail && (
                          <span className="text-muted-foreground"> · {report.subject.detail}</span>
                        )}
                      </p>
                      <p className="mt-0.5 font-mono text-sm break-all text-muted-foreground">
                        {report.subjectId}
                      </p>
                      {report.details && (
                        <blockquote className="mt-3 border-s-2 border-border-strong ps-4 text-sm leading-relaxed text-subtle-foreground">
                          {report.details}
                        </blockquote>
                      )}
                    </div>
                    <span className="shrink-0 text-sm text-muted-foreground">
                      {/* The year is now included: a queue that can hold a report
                          from last year should not print "3 Feb" for it. */}
                      {formatDayShort(report.createdAt)}
                    </span>
                  </div>

                  <div className="border-t border-border pt-4">
                    <ReportActions
                      reportId={report.id}
                      takedown={report.takedown}
                      subjectDown={report.subjectDown}
                      isSafeguarding={report.isSafeguarding}
                    />
                  </div>
                </CardContent>
              </Card>
            </StackItem>
          ))}
        </CardStack>
      )}
    </>
  );
}
