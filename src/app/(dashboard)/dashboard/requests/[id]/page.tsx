import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { CalendarPlus, PenLine } from 'lucide-react';

import { getAlternativesForBooking } from '@/features/booking/alternatives';
import {
  alternativesIntro,
  parseDeclineReason,
  showsAlternatives,
} from '@/features/booking/alternatives-rank';
import {
  AlternativeScholars,
  AlternativeScholarsSkeleton,
} from '@/features/booking/components/alternative-scholars';
import { BookingActions } from '@/features/booking/components/booking-actions';
import { BookingStatusBadge } from '@/features/booking/components/booking-card';
import { ContactPanel } from '@/features/booking/components/contact-panel';
import { NextSteps } from '@/features/booking/components/next-steps';
import { getBookingDetail, getCounterparty } from '@/features/booking/queries';
import { getLessonUrl, googleMeetReady } from '@/features/booking/video';
import { MessageThread } from '@/features/messaging/components/message-thread';
import { getConversationForBooking } from '@/features/messaging/queries';
import { ReportControl } from '@/features/moderation/components/report-control';
import { requireUser } from '@/lib/auth/guards';
import { createClient } from '@/lib/supabase/server';
import { formatDateTime, formatDay } from '@/lib/format/date';
import { formatSalaryRange } from '@/lib/format/money';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardIcon } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

import { BackLink, HeaderSkeleton, PanelHeading } from '../../../_components/work-surface';

export const metadata: Metadata = {
  title: 'Enquiry',
  robots: { index: false, follow: false },
};

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * "Tuesdays and Thursdays", not "[2,4]".
 *
 * Sorted before joining, because the array preserves the order the seeker tapped
 * the checkboxes and "Thursdays and Tuesdays" reads like a mistake.
 */
function formatWeekdays(days: number[]): string {
  const names = [...days].sort((a, b) => a - b).map((d) => `${DAY_NAMES[d]}s`);
  if (names.length === 1) return names[0]!;
  if (names.length === 7) return 'every day';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** States where a date has actually been agreed, so a calendar entry is honest. */
const CALENDAR_STATES = new Set(['accepted', 'confirmed', 'in_progress', 'completed']);

const EVENT_LABEL: Record<string, string> = {
  pending: 'Enquiry sent',
  accepted: 'Accepted — contact details shared',
  declined: 'Declined',
  confirmed: 'Terms confirmed',
  in_progress: 'Started',
  completed: 'Marked complete',
  cancelled: 'Cancelled',
  no_show: 'Recorded as a no-show',
  expired: 'Expired without a reply',
};

export default function BookingDetailPage(props: PageProps<'/dashboard/requests/[id]'>) {
  return (
    <div className="max-w-4xl">
      <BackLink href="/dashboard/requests">All enquiries</BackLink>
      <Suspense fallback={<DetailSkeleton />}>
        <Detail params={props.params} />
      </Suspense>
    </div>
  );
}

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireUser(`/dashboard/requests/${id}`);

  const detail = await getBookingDetail(id, ctx.user.id);
  // RLS already restricts this to the two parties, so a wrong id returns
  // nothing rather than revealing that the booking exists.
  if (!detail) notFound();

  const { booking, events, viewerIsScholar } = detail;
  const decline = parseDeclineReason(booking.declineReason);
  // The seeker's next step when this one did not work out (docs/03 UF-1, UF-3).
  // The scholar never sees it — suggesting their competitors to them is not a
  // feature.
  const offerAlternatives =
    !viewerIsScholar && showsAlternatives(booking.status, booking.createdAt);

  // Only fetched once unlocked — the RPC returns nothing before acceptance, so
  // there is no branch here that could leak by mistake.
  const [contact, conversation, lesson, google] = await Promise.all([
    booking.contactUnlocked ? getCounterparty(booking.id) : Promise.resolve(null),
    getConversationForBooking(booking.id),
    getLessonUrl(booking.id, { viewerIsScholar }),
    viewerIsScholar ? googleMeetReady() : Promise.resolve(null),
  ]);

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

  return (
    <>
      <DashboardHeader
        overline={`Enquiry ${booking.reference}`}
        title={booking.serviceName}
        description={
          <>
            {viewerIsScholar ? 'From' : 'With'}{' '}
            <span className="font-medium text-foreground">{booking.counterpartyName}</span>
          </>
        }
      >
        <BookingStatusBadge status={booking.status} />
        {/*
          A plain <a download>, not a fetch: the browser handles the file, so
          there is no client JS here at all. Offered only once a date is
          actually agreed — see the route, which refuses the rest.
        */}
        {CALENDAR_STATES.has(booking.status) && booking.startsOn && (
          <Button asChild variant="neutral" size="md">
            <a href={`/api/bookings/${booking.id}/calendar`} download>
              <CalendarPlus aria-hidden="true" />
              Add to calendar
            </a>
          </Button>
        )}
      </DashboardHeader>

      <div className="flex flex-col gap-8">
        <ContactPanel
          contact={contact}
          counterpartyName={booking.counterpartyName}
          viewerIsScholar={viewerIsScholar}
          status={booking.status}
          contactUnlocked={booking.contactUnlocked}
        />

        <Card>
          <CardContent className="flex flex-col gap-5 p-6 sm:p-7">
            <h2 className="type-h3">The request</h2>
            <dl className="grid gap-x-8 gap-y-4 text-base sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Format</dt>
                <dd className="font-medium text-foreground">
                  {booking.mode === 'online' ? 'Online' : 'In person'}
                </dd>
              </div>
              {booking.startsOn && (
                <div>
                  <dt className="text-muted-foreground">Ideally starting</dt>
                  <dd className="font-medium text-foreground">{formatDay(booking.startsOn)}</dd>
                </div>
              )}
              {booking.recursWeeklyOn && booking.recursWeeklyOn.length > 0 && (
                <div>
                  <dt className="text-muted-foreground">Repeats</dt>
                  <dd className="font-medium text-foreground">
                    {formatWeekdays(booking.recursWeeklyOn)}
                    {booking.recursUntil ? (
                      <span className="font-normal text-muted-foreground">
                        {' '}
                        until {formatDay(booking.recursUntil)}
                      </span>
                    ) : (
                      <span className="font-normal text-muted-foreground"> · open-ended</span>
                    )}
                  </dd>
                </div>
              )}
              {budget && (
                <div>
                  <dt className="text-muted-foreground">Budget suggested</dt>
                  <dd className="font-medium text-foreground">{budget}</dd>
                </div>
              )}
              {agreed && (
                <div>
                  <dt className="text-muted-foreground">Agreed</dt>
                  <dd className="font-medium text-foreground">{agreed}</dd>
                </div>
              )}
            </dl>

            {booking.message && (
              <div className="border-t border-border pt-5">
                <p className="text-base font-semibold text-accent-text">Their message</p>
                <blockquote className="mt-2 border-s-2 border-border-strong ps-4 leading-relaxed whitespace-pre-wrap text-subtle-foreground">
                  {booking.message}
                </blockquote>
              </div>
            )}

            {/* The stored value is a code (`out_of_area: note`); it rendered raw,
                so a seeker read "Declined: out_of_area". The label is what the
                scholar chose from. */}
            {booking.declineReason && (
              <p className="text-base text-muted-foreground">
                Declined:{' '}
                <span className="text-foreground">
                  {decline.label ?? decline.note}
                  {decline.label && decline.note ? ` — “${decline.note}”` : null}
                </span>
              </p>
            )}
            {booking.cancelReason && (
              <p className="text-base text-muted-foreground">
                Cancelled: <span className="text-foreground">{booking.cancelReason}</span>
              </p>
            )}
          </CardContent>
        </Card>

        <Card variant="elevated">
          <CardContent className="p-6 sm:p-7">
            <h2 className="mb-4 type-h3">What happens next</h2>
            <div className="mb-4">
              <NextSteps
                status={booking.status}
                viewerIsScholar={viewerIsScholar}
                counterpartyName={booking.counterpartyName}
                messageHref={conversation ? `/dashboard/messages/${conversation.id}` : null}
                lesson={lesson}
                googleConnect={
                  google?.configured && !google.connected
                    ? { next: `/dashboard/requests/${booking.id}` }
                    : null
                }
              />
            </div>
            <BookingActions
              bookingId={booking.id}
              status={booking.status}
              viewerIsScholar={viewerIsScholar}
              suggestedAmount={
                booking.budgetMaxMinor ? Math.round(booking.budgetMaxMinor / 100) : null
              }
              currencyPeriod={booking.ratePeriod ?? 'month'}
              startsOn={booking.startsOn}
            />
          </CardContent>
        </Card>

        {offerAlternatives && (
          <section
            id="alternatives"
            aria-labelledby="alternatives-heading"
            className="flex scroll-mt-24 flex-col gap-4"
          >
            <PanelHeading id="alternatives-heading" title="Other scholars who could help" />
            {/* Its own boundary: three searches the rest of the page need not
                wait for. The fallback holds the grid's space. The intro renders
                inside, because what it may truthfully say depends on the count. */}
            <Suspense fallback={<AlternativeScholarsSkeleton />}>
              <Alternatives
                bookingId={booking.id}
                intro={(count) =>
                  alternativesIntro({
                    status: booking.status,
                    reason: decline.code,
                    mode: booking.mode,
                    counterpartyName: booking.counterpartyName,
                    serviceName: booking.serviceName,
                    count,
                  })
                }
              />
            </Suspense>
          </section>
        )}

        {/* A completed booking is the only thing that can produce a review, so the
          prompt lives here rather than in a generic "rate us" nag. */}
        {booking.status === 'completed' && !viewerIsScholar && (
          <Card variant="tint">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
              <div className="flex min-w-0 items-start gap-4">
                <CardIcon>
                  <PenLine />
                </CardIcon>
                <div>
                  <h2 className="type-h3">How did it go?</h2>
                  <p className="mt-1 max-w-prose text-base leading-relaxed text-muted-foreground">
                    Your review is one of the few on Noor that can exist at all — only a completed
                    booking allows one. That is what makes it worth reading.
                  </p>
                </div>
              </div>
              <Button asChild>
                <Link href={`/dashboard/reviews/new?booking=${booking.id}`}>Write a review</Link>
              </Button>
            </CardContent>
          </Card>
        )}

        {conversation && (
          <section aria-labelledby="thread-heading" className="flex flex-col gap-4">
            <PanelHeading id="thread-heading" title="Messages" />
            <MessageThread
              conversationId={conversation.id}
              viewerId={ctx.user.id}
              initialMessages={conversation.messages}
              contactUnlocked={booking.contactUnlocked}
              counterpartyName={booking.counterpartyName}
              reportSlot={
                <ReportControl
                  subjectType="message"
                  subjectId={conversation.id}
                  subjectLabel="this conversation"
                  returnTo={`/dashboard/requests/${booking.id}`}
                />
              }
            />
          </section>
        )}

        {/*
        The enquiry itself, distinct from the conversation inside it: a seeker who
        never got a reply, or a scholar sent an abusive enquiry, has nothing to
        report at message level (PRD TS-5).
      */}
        <div className="flex flex-col items-start gap-2">
          <ReportControl
            subjectType="booking"
            subjectId={booking.id}
            subjectLabel="this enquiry"
            returnTo={`/dashboard/requests/${booking.id}`}
          />
          <p className="text-base leading-relaxed text-muted-foreground">
            Report anything that felt unsafe or dishonest. A concern about a child goes to a
            restricted queue only administrators can read.
          </p>
        </div>

        {/* The audit trail, written by a database trigger rather than by whichever
          action happened to run — so it cannot be partial. */}
        <section aria-labelledby="history-heading" className="flex flex-col gap-4">
          <PanelHeading id="history-heading" title="History" />
          <ol className="flex flex-col gap-5 border-s-2 border-border ps-6">
            {events.map((e, i) => (
              <li key={e.id} className="relative">
                <span
                  className={
                    i === events.length - 1
                      ? 'absolute -start-[1.95rem] top-1 size-3 rounded-full bg-primary ring-4 ring-primary-subtle'
                      : 'absolute -start-[1.85rem] top-1.5 size-2.5 rounded-full bg-border-strong'
                  }
                  aria-hidden="true"
                />
                <p className="text-base font-medium">{EVENT_LABEL[e.toStatus] ?? e.toStatus}</p>
                <p className="text-base text-muted-foreground">
                  {/* An explicit zone, via `lib/format/date`. A bare
                    `toLocaleString()` in a Server Component formats in the
                    *server's* timezone — the developer's locally, UTC deployed. */}
                  {formatDateTime(e.createdAt)}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}

/**
 * Read with the seeker's own client: RLS gives them their booking and their own
 * other enquiries (who to exclude); the candidates themselves come from the
 * public `search_scholars()` path inside `getAlternativesForBooking`.
 */
async function Alternatives({
  bookingId,
  intro,
}: {
  bookingId: string;
  intro: (count: number) => string;
}) {
  const supabase = await createClient();
  const result = await getAlternativesForBooking(supabase, bookingId);
  if (!result) return null;
  return (
    <div className="flex flex-col gap-4">
      <p className="-mt-2 text-base text-muted-foreground">{intro(result.scholars.length)}</p>
      <AlternativeScholars
        scholars={result.scholars}
        browseHref={result.browseHref}
        serviceName={result.serviceName}
      />
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col">
      <HeaderSkeleton />
      <div className="flex flex-col gap-8">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    </div>
  );
}
