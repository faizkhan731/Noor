import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { MessagesSquare, ShieldCheck } from 'lucide-react';

import { timeAgo } from '@/features/requests/components/request-card';
import { getInbox } from '@/features/messaging/queries';
import { requireUser } from '@/lib/auth/guards';
import { cn } from '@/lib/utils/cn';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

import { EmptyState, initials, Row, RowList } from '../../_components/work-surface';

export const metadata: Metadata = {
  title: 'Messages',
  robots: { index: false, follow: false },
};

/**
 * The inbox.
 *
 * Threads used to be reachable only from inside a booking's detail page, which
 * meant a scholar with four enquiries had to remember which one a message was
 * on. This is the list, spanning both rails — enquiries and request
 * applications — because from the reader's point of view they are the same
 * thing: someone is talking to me.
 */
export default function MessagesPage() {
  return (
    <>
      <DashboardHeader
        overline="Inbox"
        title="Messages"
        description="Everyone you are talking to. Contact details stay private until a booking is accepted."
      />
      <Suspense fallback={<InboxSkeleton />}>
        <Inbox />
      </Suspense>
    </>
  );
}

async function Inbox() {
  const ctx = await requireUser('/dashboard/messages');
  const items = await getInbox(ctx.user.id);

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<MessagesSquare />}
        title="No conversations yet"
        actions={
          <Button asChild>
            <Link href={ctx.role === 'scholar' ? '/dashboard/opportunities' : '/scholars'}>
              {ctx.role === 'scholar' ? 'Find work' : 'Find a teacher'}
            </Link>
          </Button>
        }
      >
        A conversation starts when you send an enquiry, or when a teacher replies to something you
        posted. Everything stays inside Noor.
      </EmptyState>
    );
  }

  const unread = items.filter((c) => c.unread).length;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-lg text-subtle-foreground" role="status">
        {items.length} {items.length === 1 ? 'conversation' : 'conversations'}
        {unread > 0 && <span className="font-medium text-foreground"> · {unread} unread</span>}
      </p>

      <RowList>
        {items.map((c, i) => (
          <Row key={c.id} index={i} className="flex items-start gap-4">
            <span
              aria-hidden="true"
              className={cn(
                'relative grid size-12 shrink-0 place-items-center rounded-full font-display text-base',
                c.unread
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-primary-subtle text-primary-subtle-foreground',
              )}
            >
              {initials(c.counterpartyName)}
              {c.unread && (
                <span className="absolute -end-0.5 -top-0.5 size-3 rounded-full bg-accent ring-2 ring-surface" />
              )}
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <h2
                    className={cn('truncate text-lg', c.unread ? 'font-semibold' : 'font-medium')}
                  >
                    <Link
                      href={`/dashboard/messages/${c.id}`}
                      className="after:absolute after:inset-0 after:content-['']"
                    >
                      {c.counterpartyName}
                    </Link>
                  </h2>
                  {c.unread && (
                    <Badge variant="primary" size="sm">
                      New
                    </Badge>
                  )}
                  {c.contactUnlocked && (
                    <Badge variant="success" size="sm">
                      <ShieldCheck aria-hidden="true" />
                      Contact shared
                    </Badge>
                  )}
                </div>
                {c.lastMessageAt && (
                  <span className="shrink-0 text-sm text-muted-foreground" data-tabular>
                    {timeAgo(c.lastMessageAt)}
                  </span>
                )}
              </div>

              <p className="mt-0.5 truncate text-base text-muted-foreground">{c.subject}</p>

              <p
                className={cn(
                  'mt-2 line-clamp-2 text-base leading-relaxed',
                  c.unread ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {c.lastMessage ?? 'No messages yet — say salam.'}
              </p>
            </div>
          </Row>
        ))}
      </RowList>
    </div>
  );
}

function InboxSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-4 w-36" />
      <div aria-hidden="true" className="rounded-xl border border-border bg-surface shadow-xs">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex items-start gap-4 border-b border-border px-4 py-4 last:border-b-0 sm:px-5"
          >
            <Skeleton className="size-12 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <div className="flex justify-between gap-3">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-12" />
              </div>
              <Skeleton className="h-3 w-56" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
