import Link from 'next/link';
import {
  Ban,
  CircleAlert,
  CircleCheck,
  CircleX,
  Clock,
  Hourglass,
  Lock,
  MapPin,
  MessageSquare,
  CirclePlay,
  type LucideIcon,
} from 'lucide-react';

import { formatDay } from '@/lib/format/date';
import { formatSalaryRange } from '@/lib/format/money';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import type { BookingSummary } from '../queries';
import type { BookingStatus } from '../schemas';
import { JoinLesson } from './join-lesson';

/** Status is words plus an icon, never colour alone. */
const STATUS: Record<
  BookingStatus,
  {
    label: string;
    variant: 'neutral' | 'primary' | 'gold' | 'success' | 'warning' | 'danger';
    icon: LucideIcon;
  }
> = {
  pending: { label: 'Awaiting reply', variant: 'warning', icon: Hourglass },
  accepted: { label: 'Accepted', variant: 'success', icon: CircleCheck },
  declined: { label: 'Declined', variant: 'neutral', icon: CircleX },
  confirmed: { label: 'Confirmed', variant: 'primary', icon: CircleCheck },
  in_progress: { label: 'In progress', variant: 'primary', icon: CirclePlay },
  completed: { label: 'Completed', variant: 'success', icon: CircleCheck },
  cancelled: { label: 'Cancelled', variant: 'neutral', icon: Ban },
  no_show: { label: 'No-show', variant: 'danger', icon: CircleAlert },
  expired: { label: 'Expired', variant: 'neutral', icon: Clock },
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const meta = STATUS[status];
  const Icon = meta.icon;
  return (
    <Badge variant={meta.variant}>
      <Icon aria-hidden="true" />
      {meta.label}
    </Badge>
  );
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

/**
 * One plain sentence about where this enquiry stands and what happens next,
 * written for the person looking at it.
 */
export function statusLine(status: BookingStatus, viewerIsScholar: boolean, name: string): string {
  switch (status) {
    case 'pending':
      return viewerIsScholar
        ? `${name} is waiting for your reply. Accept to share contact details, message them and teach by video.`
        : `Waiting for ${name} to reply. We will tell you as soon as they do.`;
    case 'accepted':
    case 'confirmed':
    case 'in_progress':
      return viewerIsScholar
        ? 'Accepted. Message the student, then start a video lesson.'
        : `${name} accepted. You can message them and join a video lesson.`;
    case 'declined':
      return viewerIsScholar
        ? 'You declined this enquiry.'
        : `${name} cannot take this on. You can look at other teachers.`;
    case 'completed':
      return 'This engagement is complete.';
    case 'expired':
      return viewerIsScholar
        ? 'This enquiry closed because no reply was sent.'
        : `${name} did not reply in time. You can look at other teachers.`;
    case 'cancelled':
      return 'This enquiry was cancelled.';
    case 'no_show':
      return 'This engagement was recorded as a no-show.';
  }
}

export function BookingCard({
  booking,
  href,
  viewerIsScholar,
  lesson,
}: {
  booking: BookingSummary;
  href: string;
  viewerIsScholar: boolean;
  /** Where to go once accepted. Computed by the page, on the server, from rows RLS returned. */
  lesson?: { videoUrl: string | null; messageHref: string | null };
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
    <Card variant="flat" interactive="subtle" className="relative shadow-xs">
      <CardContent className="flex flex-col gap-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          {/*
            Before acceptance a seeker's name is all the scholar sees — no
            contact details, by construction (TS-1).
          */}
          <h3 className="font-display text-2xl leading-snug">
            <Link href={href} className="after:absolute after:inset-0 after:content-['']">
              {booking.counterpartyName}
            </Link>
          </h3>
          <BookingStatusBadge status={booking.status} />
        </div>

        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-base text-muted-foreground">
          <span className="font-medium text-foreground">{booking.serviceName}</span>
          <span className="flex items-center gap-1.5">
            <MapPin className="size-4" aria-hidden="true" />
            {booking.mode === 'online' ? 'Online' : 'In person'}
          </span>
          {/* Through `lib/format/date`: this rendered the raw column for two
              milestones, so the card read "from 2026-03-01". */}
          {booking.startsOn && <span>from {formatDay(booking.startsOn)}</span>}
        </p>

        {booking.message && (
          <p className="line-clamp-2 text-lg leading-relaxed text-subtle-foreground">
            {booking.message}
          </p>
        )}

        <p className="text-lg leading-relaxed font-medium text-foreground">
          {statusLine(booking.status, viewerIsScholar, booking.counterpartyName)}
        </p>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-base text-muted-foreground">
          {agreed ? (
            <span className="font-medium text-foreground">Agreed {agreed}</span>
          ) : budget ? (
            <span>Budget {budget}</span>
          ) : null}

          {!booking.contactUnlocked && booking.status === 'pending' && (
            <span className="flex items-center gap-1.5">
              <Lock className="size-4" aria-hidden="true" />
              {viewerIsScholar
                ? 'Phone and email are shared once you accept'
                : 'Contact details hidden'}
            </span>
          )}

          {remaining && (
            <span className="flex items-center gap-1.5 text-accent-text">
              <Clock className="size-4" aria-hidden="true" />
              {remaining}
            </span>
          )}
        </div>

        {/* Actions sit above the card's stretched link (z-10) so they stay clickable. */}
        {booking.status === 'pending' && viewerIsScholar && (
          <div className="relative z-10 flex flex-wrap gap-3">
            <Button asChild size="md">
              <Link href={href}>Accept and reply</Link>
            </Button>
            <Button asChild variant="neutral" size="md">
              <Link href={href}>Decline</Link>
            </Button>
          </div>
        )}

        {lesson && (lesson.messageHref || lesson.videoUrl) && (
          <div className="relative z-10 flex flex-wrap items-start gap-x-6 gap-y-3">
            {lesson.messageHref && (
              <Button asChild variant="neutral" size="md">
                <Link href={lesson.messageHref}>
                  <MessageSquare aria-hidden="true" />
                  {viewerIsScholar ? 'Message the student' : 'Message your teacher'}
                </Link>
              </Button>
            )}
            {lesson.videoUrl && (
              <JoinLesson
                url={lesson.videoUrl}
                viewerIsScholar={viewerIsScholar}
                label={viewerIsScholar ? 'Start video lesson' : 'Join video lesson'}
                showNote={false}
              />
            )}
          </div>
        )}
        {lesson?.videoUrl && (
          <p className="text-base leading-relaxed text-muted-foreground">
            Video opens in a new tab. Anyone with the link can join, so only share it with your{' '}
            {viewerIsScholar ? 'student' : 'teacher'}.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
