import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Inbox } from 'lucide-react';

import { BookingCard } from '@/features/booking/components/booking-card';
import { countByStatus, getBookingsFor } from '@/features/booking/queries';
import { getLessonUrls } from '@/features/booking/video';
import { getConversationIdsByBooking } from '@/features/messaging/queries';
import { requireUser } from '@/lib/auth/guards';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

import {
  EmptyState,
  HeaderSkeleton,
  PanelHeading,
  StackItem,
} from '../../_components/work-surface';

export const metadata: Metadata = {
  title: 'Enquiries',
  robots: { index: false, follow: false },
};

/**
 * The scholar's inbox and the seeker's sent list are the same component.
 *
 * Which side you are on decides the labels and the link target, not the
 * structure — two copies would drift, and one of them would quietly stop
 * showing a status.
 */
export default function RequestsPage() {
  return (
    <Suspense fallback={<RequestsSkeleton />}>
      <RequestsBody />
    </Suspense>
  );
}

async function RequestsBody() {
  const ctx = await requireUser('/dashboard/requests');
  const isScholar = ctx.role !== 'seeker';
  const bookings = await getBookingsFor(ctx.user.id, isScholar ? 'scholar' : 'seeker');
  const counts = countByStatus(bookings);
  const lessonIds = bookings
    .filter((b) => ['accepted', 'confirmed', 'in_progress'].includes(b.status))
    .map((b) => b.id);
  const [videoUrls, conversations] = await Promise.all([
    getLessonUrls(lessonIds, { viewerIsScholar: isScholar }),
    getConversationIdsByBooking(lessonIds),
  ]);

  const groups = [
    {
      key: 'new',
      title: isScholar ? 'Needs your reply' : 'Awaiting a reply',
      statuses: ['pending'],
    },
    { key: 'active', title: 'In progress', statuses: ['accepted', 'confirmed', 'in_progress'] },
    { key: 'done', title: 'Completed', statuses: ['completed'] },
    { key: 'closed', title: 'Closed', statuses: ['declined', 'cancelled', 'no_show', 'expired'] },
  ] as const;

  return (
    <>
      <DashboardHeader
        overline={isScholar ? 'Work' : 'Your needs'}
        title={isScholar ? 'Enquiries' : 'My enquiries'}
        description={
          isScholar
            ? `${counts.new} awaiting your reply · ${counts.active} in progress`
            : `${counts.active} in progress · ${counts.completed} completed`
        }
      />

      {bookings.length === 0 ? (
        <EmptyState
          icon={<Inbox />}
          title={isScholar ? 'No enquiries yet' : 'You have not sent any enquiries'}
          actions={
            <Button asChild>
              <Link href={isScholar ? '/dashboard' : '/scholars'}>
                {isScholar ? 'Back to dashboard' : 'Browse scholars'}
              </Link>
            </Button>
          }
        >
          {isScholar
            ? 'A published, verified profile is what gets you found. Families search by city, service and language.'
            : 'Find a scholar whose experience fits what you need, and send them a message.'}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-10">
          {groups.map((group) => {
            const items = bookings.filter((b) =>
              (group.statuses as readonly string[]).includes(b.status),
            );
            if (items.length === 0) return null;

            return (
              <section key={group.key} className="flex flex-col gap-4">
                <PanelHeading title={group.title} count={items.length} />
                <ul className="grid gap-4 lg:grid-cols-2">
                  {items.map((b, i) => (
                    <StackItem key={b.id} index={i} className="h-full">
                      <BookingCard
                        booking={b}
                        viewerIsScholar={isScholar}
                        href={`/dashboard/requests/${b.id}`}
                        lesson={
                          videoUrls.has(b.id) || conversations.has(b.id)
                            ? {
                                video: videoUrls.get(b.id) ?? null,
                                messageHref: conversations.has(b.id)
                                  ? `/dashboard/messages/${conversations.get(b.id)}`
                                  : null,
                              }
                            : undefined
                        }
                      />
                    </StackItem>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

function RequestsSkeleton() {
  return (
    <div className="flex flex-col">
      <HeaderSkeleton />
      <div className="flex flex-col gap-4">
        <Skeleton className="h-6 w-48" />
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
