import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  HelpCircle,
  Landmark,
} from 'lucide-react';

import {
  getExpiringVerifications,
  getVerificationQueue,
  slaBand,
} from '@/features/verification/queries';
import { VERIFICATION_LEVELS, type VerificationLevel } from '@/config/site';
import { requireStaff } from '@/lib/auth/guards';
import { cn } from '@/lib/utils/cn';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Button, buttonVariants } from '@/shared/ui/button';

import { StatusPill } from '../../_components/admin-ui';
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
const SLA_TONE = {
  ok: 'neutral',
  warn: 'wait',
  late: 'bad',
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
      />

      <div className="flex flex-col gap-10">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-baseline gap-3 rounded-xl border border-border bg-surface p-5 shadow-xs">
            <span className="type-numeral text-5xl" data-tabular>
              {items.length}
            </span>
            <span className="text-lg text-subtle-foreground">waiting for a decision</span>
          </div>
          <div className="flex items-baseline gap-3 rounded-xl border border-border bg-surface p-5 shadow-xs">
            <span className="type-numeral text-5xl" data-tabular>
              {breaching}
            </span>
            <span className="text-lg text-subtle-foreground">past the 48-hour target</span>
          </div>
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 />}
            tone="success"
            title="The queue is clear"
            actions={
              <Button asChild variant="neutral">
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
              const level =
                VERIFICATION_LEVELS[item.requestedLevel as VerificationLevel]?.label ??
                item.requestedLevel;
              const waited =
                item.hoursWaiting < 24
                  ? `${Math.round(item.hoursWaiting)} hours`
                  : `${Math.floor(item.hoursWaiting / 24)} days`;
              return (
                <Row
                  key={item.requestId}
                  index={i}
                  className="flex flex-wrap items-center gap-x-5 gap-y-3 py-5"
                >
                  <div className="min-w-0 flex-1 basis-64">
                    <h2 className="font-display text-2xl leading-snug">
                      <Link
                        href={`/admin/verification/${item.requestId}`}
                        className="after:absolute after:inset-0 after:content-['']"
                      >
                        {item.fullName}
                      </Link>
                    </h2>
                    <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-base text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <FileText className="size-4" aria-hidden="true" />
                        {item.documentCount} document{item.documentCount === 1 ? '' : 's'} for{' '}
                        {level}
                      </span>
                      <span>Account {item.accountAgeDays} days old</span>
                      {item.knownInstitution && (
                        <span className="flex items-center gap-1.5 text-[var(--success-text)]">
                          <Landmark className="size-4" aria-hidden="true" />
                          Known institution
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {item.status === 'info_requested' ? (
                      <StatusPill tone="wait" icon={<HelpCircle aria-hidden="true" />}>
                        Needs info from them
                      </StatusPill>
                    ) : (
                      <StatusPill
                        tone={SLA_TONE[band]}
                        icon={
                          band === 'ok' ? (
                            <Clock aria-hidden="true" />
                          ) : (
                            <AlertTriangle aria-hidden="true" />
                          )
                        }
                      >
                        {band === 'ok' ? 'Waiting' : 'Overdue'} {waited}
                      </StatusPill>
                    )}
                    {/* Visual only: the heading link above is stretched over the row,
                        so this is one target, not two. */}
                    <span
                      aria-hidden="true"
                      className={cn(buttonVariants({ size: 'sm' }), 'rtl:flex-row-reverse')}
                    >
                      Review
                      <ChevronRight className="rtl:rotate-180" />
                    </span>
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
              <p className="text-base text-muted-foreground">
                {item.expiredCount > 0
                  ? `${item.expiredCount} of ${item.datedDocumentCount} expired`
                  : `earliest of ${item.datedDocumentCount} expires ${item.earliestExpiry}`}
              </p>
            </div>
            {item.daysRemaining < 0 ? (
              <StatusPill tone="bad" icon={<AlertTriangle aria-hidden="true" />}>
                Lapsed {Math.abs(item.daysRemaining)} days ago
              </StatusPill>
            ) : (
              <StatusPill tone="wait" icon={<Clock aria-hidden="true" />}>
                {item.daysRemaining} days left
              </StatusPill>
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
