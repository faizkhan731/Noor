import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowRight, CheckCircle2, Clock, Handshake, XCircle } from 'lucide-react';

import { getBookingFunnel, listBookings, type AdminBooking } from '@/features/admin/queries';
import type { BookingStatusFilter } from '@/features/admin/queries';
import { timeAgo } from '@/features/requests/components/request-card';
import { requireStaff } from '@/lib/auth/guards';
import { formatSalaryRange } from '@/lib/format/money';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Stagger } from '@/shared/motion/stagger';
import { DocumentLink } from '@/shared/navigation/document-link';

import {
  EmptyState,
  FilterTabs,
  PanelHeading,
  ResultCount,
  Row,
  RowList,
  RowListSkeleton,
  StatTile,
  StatTileSkeleton,
} from '../../../(dashboard)/_components/work-surface';

export const metadata: Metadata = {
  title: 'Engagements',
  robots: { index: false, follow: false },
};

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Awaiting reply' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'declined', label: 'Declined' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'no_show', label: 'No show' },
  { value: 'expired', label: 'Expired' },
] as const;

const STATUS_TONE: Record<string, 'success' | 'neutral' | 'warning' | 'danger' | 'primary'> = {
  pending: 'warning',
  accepted: 'primary',
  confirmed: 'primary',
  in_progress: 'primary',
  completed: 'success',
  declined: 'neutral',
  cancelled: 'neutral',
  expired: 'neutral',
  no_show: 'danger',
};

/**
 * Every engagement, with the funnel above it (docs/10 §3).
 *
 * **No contact details, and there is no way to add them here.** PRD TS-1 gates a
 * phone number behind acceptance, and the only path to one is
 * `booking_contact()`, which returns nothing until the booking is accepted *and*
 * is scoped to the two parties — staff are not a party. So this page shows what
 * oversight of a funnel actually needs: who, what service, which state, how long
 * it took. `listBookings()`'s column list stops there.
 *
 * The message body is not shown either. A moderator investigating a report opens
 * the report, which carries the subject; a list of every enquiry ever sent is not
 * where a support conversation should start.
 */
export default function AdminBookingsPage(props: PageProps<'/admin/bookings'>) {
  return (
    <>
      <DashboardHeader
        overline="Manage"
        title="Engagements"
        description="Enquiries and the engagements they became. Contact details are never shown here — they are released to the two parties on acceptance and to nobody else."
      />
      <Suspense fallback={<ListSkeleton />}>
        <List searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function List({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaff('/admin/bookings');

  const params = await searchParams;
  const statusRaw = Array.isArray(params.status) ? params.status[0] : params.status;
  const status = STATUS_TABS.some((t) => t.value && t.value === statusRaw)
    ? (statusRaw as BookingStatusFilter)
    : undefined;

  const [bookings, funnel] = await Promise.all([listBookings({ status }), getBookingFunnel()]);

  // The two rates that say whether the marketplace is working. Guarded against a
  // zero denominator rather than rendered as NaN%, which is how an empty
  // deployment's dashboard reads as broken.
  const answered = funnel.total - funnel.pending - funnel.expired;
  const acceptRate =
    answered > 0
      ? Math.round(
          ((funnel.accepted + funnel.completed) /
            (funnel.accepted + funnel.completed + funnel.declined || 1)) *
            100,
        )
      : null;
  const completionRate =
    funnel.total > 0 ? Math.round((funnel.completed / funnel.total) * 100) : null;

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="funnel-heading" className="flex flex-col gap-4">
        <PanelHeading
          id="funnel-heading"
          title="The demand funnel"
          description="Counted over the whole table, not over the rows below — a funnel computed from one page would be a funnel of the sixty most recent enquiries."
        />
        <Stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" itemClassName="h-full">
          <StatTile icon={<Handshake />} value={funnel.total} label="Enquiries" sub="All time" />
          <StatTile
            icon={<Clock />}
            value={funnel.pending}
            label="Awaiting a reply"
            sub="Within the 14-day window"
            tone="gold"
          />
          <StatTile
            icon={<CheckCircle2 />}
            value={funnel.completed}
            label="Completed"
            sub={completionRate === null ? 'None yet' : `${completionRate}% of all enquiries`}
          />
          <StatTile
            icon={<XCircle />}
            value={funnel.declined + funnel.cancelled + funnel.expired + funnel.noShow}
            label="Closed without an engagement"
            sub={
              acceptRate === null
                ? 'Nothing answered yet'
                : `${acceptRate}% of answered enquiries accepted`
            }
            muted
          />
        </Stagger>
      </section>

      <section aria-labelledby="list-heading" className="flex flex-col gap-4">
        <PanelHeading id="list-heading" title="Every engagement" />
        <div className="rounded-xl border border-border bg-surface p-3 shadow-xs sm:p-4">
          <FilterTabs
            label="Filter by status"
            items={STATUS_TABS.map((t) => ({
              key: t.value || 'all',
              href: t.value ? `/admin/bookings?status=${t.value}` : '/admin/bookings',
              label: t.label,
              active: (statusRaw ?? '') === t.value,
            }))}
          />
        </div>

        <ResultCount>
          {bookings.length} {bookings.length === 1 ? 'engagement' : 'engagements'}
          {bookings.length === 60 && ' (showing the 60 most recent)'}
        </ResultCount>

        {bookings.length === 0 ? (
          <Empty filtered={Boolean(status)} />
        ) : (
          <RowList>
            {bookings.map((b, i) => (
              <Row
                key={b.id}
                id={`booking-${b.id}`}
                index={i}
                className="flex scroll-mt-24 flex-wrap items-start justify-between gap-x-4 gap-y-3"
              >
                <BookingRow booking={b} />
              </Row>
            ))}
          </RowList>
        )}
      </section>
    </div>
  );
}

function BookingRow({ booking }: { booking: AdminBooking }) {
  const agreed = booking.agreedAmountMinor
    ? formatSalaryRange(
        booking.agreedAmountMinor,
        null,
        booking.currency,
        booking.ratePeriod ?? 'month',
      )
    : null;

  return (
    <>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="font-medium">{booking.seekerName}</span>
          <ArrowRight
            className="size-3.5 text-muted-foreground rtl:rotate-180"
            aria-hidden="true"
          />
          <span className="sr-only"> to </span>
          <span className="font-medium">{booking.scholarName}</span>
          <span className="text-muted-foreground"> · {booking.serviceName}</span>
        </p>

        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <Badge variant={STATUS_TONE[booking.status] ?? 'neutral'} size="sm" dot>
            {booking.status.replace(/_/g, ' ')}
          </Badge>
          <Badge variant="outline" size="sm">
            {booking.mode}
          </Badge>
          <span className="font-mono text-xs text-muted-foreground">{booking.reference}</span>
        </div>

        <p className="mt-1 text-xs text-muted-foreground">
          Raised {timeAgo(booking.createdAt)}
          {booking.respondedAt && ` · answered ${timeAgo(booking.respondedAt)}`}
          {booking.completedAt && ` · completed ${timeAgo(booking.completedAt)}`}
          {agreed && ` · agreed ${agreed}`}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {booking.scholarSlug && (
          <Button asChild variant="ghost" size="sm">
            {/* No prefetch — see the note on the equivalent link in
                  `/admin/scholars`: sixty rows of prefetching costs the page its
                  own navigations. */}
            <Link href={`/scholars/${booking.scholarSlug}`} prefetch={false}>
              Teacher profile
            </Link>
          </Button>
        )}
      </div>
    </>
  );
}

function Empty({ filtered }: { filtered: boolean }) {
  return (
    <EmptyState
      icon={<Handshake />}
      title={filtered ? 'No engagement is in that state' : 'No enquiries yet'}
      actions={
        filtered ? (
          <Button asChild variant="outline">
            <DocumentLink href="/admin/bookings">See all engagements</DocumentLink>
          </Button>
        ) : (
          <Button asChild variant="outline">
            <Link href="/admin/scholars?status=listed">Check who is listed</Link>
          </Button>
        )
      }
    >
      {filtered
        ? 'The funnel above counts the whole table, so a state with nothing in it here is genuinely empty rather than filtered out of view.'
        : 'An enquiry is the first thing a family does after finding a teacher. If the funnel is empty while profiles are listed, the gap is in discovery, not here.'}
    </EmptyState>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-10">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <StatTileSkeleton key={i} />
        ))}
      </div>
      <RowListSkeleton rows={6} />
    </div>
  );
}
