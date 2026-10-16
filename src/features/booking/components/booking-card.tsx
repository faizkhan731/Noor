import Link from 'next/link';
import { Clock, Lock, MapPin } from 'lucide-react';

import { formatDay } from '@/lib/format/date';
import { formatSalaryRange } from '@/lib/format/money';
import { Badge } from '@/shared/ui/badge';
import { Card, CardContent } from '@/shared/ui/card';
import type { BookingSummary } from '../queries';
import type { BookingStatus } from '../schemas';

const STATUS: Record<
  BookingStatus,
  { label: string; variant: 'neutral' | 'primary' | 'gold' | 'success' | 'warning' | 'danger' }
> = {
  pending: { label: 'Awaiting reply', variant: 'warning' },
  accepted: { label: 'Accepted', variant: 'success' },
  declined: { label: 'Declined', variant: 'neutral' },
  confirmed: { label: 'Confirmed', variant: 'primary' },
  in_progress: { label: 'In progress', variant: 'primary' },
  completed: { label: 'Completed', variant: 'success' },
  cancelled: { label: 'Cancelled', variant: 'neutral' },
  no_show: { label: 'No-show', variant: 'danger' },
  expired: { label: 'Expired', variant: 'neutral' },
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const meta = STATUS[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}

/**
 * Time left to reply, as remaining time rather than a red shaming badge.
 *
 * The metric this feeds (`response_rate`) is disclosed on the public profile,
 * so a scholar is told exactly what is being measured (docs/10 §1).
 */
function timeLeft(expiresAt: string): string | null {
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return null;
  const hours = Math.floor(ms / 3_600_000);
  if (hours < 1) return 'under an hour left to reply';
  if (hours < 48) return `${hours} hours left to reply`;
  return `${Math.floor(hours / 24)} days left to reply`;
}

export function BookingCard({
  booking,
  href,
  viewerIsScholar,
}: {
  booking: BookingSummary;
  href: string;
  viewerIsScholar: boolean;
}) {
  const budget = formatSalaryRange(
    booking.budgetMinMinor,
    booking.budgetMaxMinor,
    booking.currency,
    booking.ratePeriod ?? 'month',
  );
  const agreed = booking.agreedAmountMinor
    ? formatSalaryRange(
        booking.agreedAmountMinor,
        null,
        booking.currency,
        booking.ratePeriod ?? 'month',
      )
    : null;

  const remaining = booking.status === 'pending' ? timeLeft(booking.expiresAt) : null;

  return (
    <Card interactive className="relative">
      <CardContent className="flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="font-display text-lg leading-snug">
            <Link href={href} className="after:absolute after:inset-0 after:content-['']">
              {booking.serviceName}
            </Link>
          </h3>
          <BookingStatusBadge status={booking.status} />
        </div>

        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>
            {viewerIsScholar ? 'From' : 'With'}{' '}
            {/*
              Before acceptance a seeker's name is all the scholar sees — no
              contact details, by construction (TS-1).
            */}
            <span className="font-medium text-foreground">{booking.counterpartyName}</span>
          </span>
          <span className="flex items-center gap-1">
            <MapPin className="size-3.5" aria-hidden="true" />
            {booking.mode === 'online' ? 'Online' : 'In person'}
          </span>
          {/* Through `lib/format/date`: this rendered the raw column for two
              milestones, so the card read "from 2026-03-01". */}
          {booking.startsOn && <span>from {formatDay(booking.startsOn)}</span>}
        </p>

        {booking.message && (
          <p className="line-clamp-2 text-sm leading-relaxed text-subtle-foreground">
            {booking.message}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {agreed ? (
            <span className="font-medium text-foreground">Agreed {agreed}</span>
          ) : budget ? (
            <span>Budget {budget}</span>
          ) : null}

          {!booking.contactUnlocked && booking.status === 'pending' && (
            <span className="flex items-center gap-1">
              <Lock className="size-3.5" aria-hidden="true" />
              Contact details hidden
            </span>
          )}

          {remaining && (
            <span className={'flex items-center gap-1 text-accent-text'}>
              <Clock className="size-3.5" aria-hidden="true" />
              {remaining}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
