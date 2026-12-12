import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ExternalLink } from 'lucide-react';

import { JoinLesson } from '@/features/booking/components/join-lesson';
import { getLessonAccess } from '@/features/booking/video';
import { MessageThread } from '@/features/messaging/components/message-thread';
import { getConversation, getConversationHeader } from '@/features/messaging/queries';
import { ReportControl } from '@/features/moderation/components/report-control';
import { requireUser } from '@/lib/auth/guards';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

import { BackLink, HeaderSkeleton } from '../../../_components/work-surface';

export const metadata: Metadata = {
  title: 'Conversation',
  robots: { index: false, follow: false },
};

export default function ConversationPage(props: PageProps<'/dashboard/messages/[id]'>) {
  return (
    <div className="max-w-3xl">
      <BackLink href="/dashboard/messages">All messages</BackLink>

      <Suspense fallback={<ThreadSkeleton />}>
        <Thread params={props.params} />
      </Suspense>
    </div>
  );
}

async function Thread({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireUser('/dashboard/messages');
  const { id } = await params;

  const [conversation, header] = await Promise.all([
    getConversation(id),
    getConversationHeader(id, ctx.user.id),
  ]);

  // RLS limits both reads to participants, so a non-participant gets nothing —
  // and a 404 rather than a 403, which does not confirm the id is real.
  if (!conversation || !header) notFound();

  // Only a booking conversation has a lesson, and only an accepted one gets a URL.
  const lesson = conversation.bookingId
    ? await getLessonAccess(conversation.bookingId, ctx.user.id)
    : null;

  return (
    <>
      <DashboardHeader
        overline="Conversation"
        title={header.counterpartyName}
        description={header.subject}
      >
        {header.contextHref && (
          <Button asChild variant="neutral" size="sm">
            <Link href={header.contextHref}>
              Open context
              <ExternalLink aria-hidden="true" />
            </Link>
          </Button>
        )}
      </DashboardHeader>

      {lesson && (
        <JoinLesson url={lesson.url} viewerIsScholar={lesson.viewerIsScholar} className="mb-6" />
      )}

      <MessageThread
        conversationId={conversation.id}
        viewerId={ctx.user.id}
        initialMessages={conversation.messages}
        contactUnlocked={header.contactUnlocked}
        counterpartyName={header.counterpartyName}
        kind={conversation.applicationId ? 'application' : 'booking'}
        reportSlot={
          <ReportControl
            subjectType="message"
            subjectId={conversation.id}
            subjectLabel="this conversation"
            returnTo={`/dashboard/messages/${conversation.id}`}
          />
        }
      />
    </>
  );
}

function ThreadSkeleton() {
  return (
    <div className="flex flex-col">
      <HeaderSkeleton />
      <div className="rounded-xl border border-border bg-surface shadow-sm">
        <Skeleton className="h-12 w-full rounded-none rounded-t-xl" />
        <div className="flex h-[min(28rem,60dvh)] flex-col justify-end gap-4 px-6 py-5">
          <Skeleton className="h-12 w-3/5 rounded-2xl" />
          <Skeleton className="ms-auto h-10 w-1/2 rounded-2xl" />
          <Skeleton className="h-16 w-2/3 rounded-2xl" />
        </div>
        <div className="flex gap-2 border-t border-border p-4">
          <Skeleton className="h-16 flex-1 rounded-lg" />
          <Skeleton className="size-11 rounded-full" />
        </div>
      </div>
    </div>
  );
}
