import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { CheckCircle2, ChevronRight, Clock, FileText, Landmark } from 'lucide-react';

import {
  getExpiringVerifications,
  getVerificationQueue,
  slaBand,
} from '@/features/verification/queries';
import { requireStaff } from '@/lib/auth/guards';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';

import {
  EmptyState,
  HeaderSkeleton,
  PanelHeading,
  Row,
  RowList,
  RowListSkeleton,
} from '../../../(dashboard)/_components/work-surface';

export const metadata: Metadata = {
  title: 'Verification queue',
  robots: { index: false, follow: false },
};

/**
 * SLA as a badge. `warn` was `text-[var(--color-warning)]` as bare text, which is
 * the warning *fill* colour and is not held to AA as ink on a light surface; the
 * warning Badge pairs it with its measured text token instead.
 */
const SLA_BADGE = {
  ok: 'neutral',
  warn: 'warning',
  late: 'danger',
} as const;

export default function VerificationQueuePage() {
  return (
    <Suspense fallback={<QueueSkeleton />}>
      <Queue />
    </Suspense>
  );
}

async function Queue() {
  await requireStaff('/admin/verification');
  const items = await getVerificationQueue();

  const breaching = items.filter((i) => slaBand(i.hoursWaiting) !== 'ok').length;

  return (
    <>
      {/* Queue depth is a staffing decision, so it is stated rather than
          buried — a silent backlog is how the 48h SLA quietly dies. */}
      <DashboardHeader
        overline="Trust & safety"
        title="Verification queue"
        description="Certificates submitted by scholars, checked by hand against the issuing institution. Oldest first; the target is a decision within 48 hours."
      >
        <Badge variant="neutral" size="lg">
          {items.length} waiting
        </Badge>
        {breaching > 0 && (
          <Badge variant="danger" size="lg" dot>
            {breaching} past the 48-hour target
          </Badge>
        )}
      </DashboardHeader>

      <div className="flex flex-col gap-10">
        {items.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 />}
            tone="success"
            title="The queue is clear"
            actions={
              <Button asChild variant="outline">
                <Link href="/admin/audit?action=verification">See past decisions</Link>
              </Button>
            }
          >
            Nothing is waiting on a decision.
          </EmptyState>
        ) : (
          <RowList>
            {items.map((item, i) => {
              const band = slaBand(item.hoursWaiting);
              return (
                <Row
                  key={item.requestId}
                  index={i}
                  className="flex flex-wrap items-center gap-x-4 gap-y-3"
                >
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-lg leading-snug">
                      <Link
                        href={`/admin/verification/${item.requestId}`}
                        className="after:absolute after:inset-0 after:content-['']"
                      >
                        {item.fullName}
                      </Link>
                    </h2>
                    <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <FileText className="size-3.5" aria-hidden="true" />
                        {item.documentCount} document{item.documentCount === 1 ? '' : 's'}
                      </span>
                      <span>Account {item.accountAgeDays}d old</span>
                      {item.knownInstitution && (
                        <span className="flex items-center gap-1 text-[var(--success-text)]">
                          <Landmark className="size-3.5" aria-hidden="true" />
                          Known institution
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {item.status === 'info_requested' && (
                      <Badge variant="warning">Awaiting their reply</Badge>
                    )}
                    <Badge variant={SLA_BADGE[band]}>
                      <Clock aria-hidden="true" />
                      {item.hoursWaiting < 24
                        ? `${Math.round(item.hoursWaiting)}h`
                        : `${Math.floor(item.hoursWaiting / 24)}d`}
                      <span className="sr-only"> waiting</span>
                    </Badge>
                    <ChevronRight
                      className="size-4 text-muted-foreground rtl:rotate-180"
                      aria-hidden="true"
                    />
                  </div>
                </Row>
              );
            })}
          </RowList>
        )}

        <ExpiringSoon />
      </div>
    </>
  );
}

/**
 * Verifications with a lapse coming.
 *
 * Below the live queue because it is not a decision waiting on anyone — the
 * nightly job handles the downgrade on its own. It is here so staff can reach a
 * scholar *before* their badge disappears, which is the difference between
 * housekeeping and a support ticket.
 */
async function ExpiringSoon() {
  const items = await getExpiringVerifications(45);
  if (items.length === 0) return null;

  const lapsed = items.filter((i) => i.daysRemaining < 0);

  return (
    <section aria-labelledby="expiring-heading" className="flex flex-col gap-4">
      <PanelHeading
        id="expiring-heading"
        title="Verification documents expiring"
        count={items.length}
        description={
          <>
            In the next 45 days
            {lapsed.length > 0 && (
              <span className="text-[var(--danger-text)]"> · {lapsed.length} already lapsed</span>
            )}
          </>
        }
      />

      <RowList>
        {items.map((item, i) => (
          <Row
            key={item.scholarId}
            index={i}
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <Link
                href={`/scholars/${item.slug}`}
                prefetch={false}
                className="rounded-md font-medium underline underline-offset-4"
              >
                {item.fullName}
              </Link>
              <p className="text-sm text-muted-foreground">
                {item.expiredCount > 0
                  ? `${item.expiredCount} of ${item.datedDocumentCount} expired`
                  : `earliest of ${item.datedDocumentCount} expires ${item.earliestExpiry}`}
              </p>
            </div>
            {item.daysRemaining < 0 ? (
              <Badge variant="danger">Lapsed {Math.abs(item.daysRemaining)}d ago</Badge>
            ) : (
              <Badge variant="warning">{item.daysRemaining}d left</Badge>
            )}
          </Row>
        ))}
      </RowList>
    </section>
  );
}

function QueueSkeleton() {
  return (
    <div className="flex flex-col">
      <HeaderSkeleton />
      <RowListSkeleton rows={3} />
    </div>
  );
}
