import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Bell, BellRing, MessageSquare, ShieldCheck, Star } from 'lucide-react';

import { MarkAllRead } from '@/features/notifications/mark-all-read';
import { timeAgo } from '@/features/requests/components/request-card';
import { requireUser } from '@/lib/auth/guards';
import { createClient } from '@/lib/supabase/server';
import { cn } from '@/lib/utils/cn';
import { DashboardHeader } from '@/shared/layout/page-header';

import { isHashHref } from '@/config/nav';
import {
  EmptyState,
  HeaderSkeleton,
  Row,
  RowList,
  RowListSkeleton,
} from '../../_components/work-surface';

export const metadata: Metadata = {
  title: 'Notifications',
  robots: { index: false, follow: false },
};

/** Icon per `notification_kind`. Unknown kinds fall back rather than crash. */
const ICONS: Record<string, typeof Bell> = {
  booking_request: BellRing,
  booking_update: BellRing,
  message: MessageSquare,
  review: Star,
  verification: ShieldCheck,
  system: Bell,
};

export default function NotificationsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Feed />
    </Suspense>
  );
}

async function Feed() {
  const ctx = await requireUser('/dashboard/notifications');
  const supabase = await createClient();

  const { data } = await supabase
    .from('notifications')
    .select('id, kind, title, body, url, read_at, created_at')
    .eq('user_id', ctx.user.id)
    .order('created_at', { ascending: false })
    .limit(100);

  const items = data ?? [];
  const unread = items.filter((n) => !n.read_at).length;

  return (
    <>
      <DashboardHeader
        overline="Inbox"
        title="Notifications"
        description={
          unread === 0 ? 'You are up to date.' : `${unread} unread of the last ${items.length}.`
        }
      >
        <MarkAllRead disabled={unread === 0} />
      </DashboardHeader>

      {items.length === 0 ? (
        <EmptyState icon={<Bell />} title="Nothing yet">
          We will tell you here when someone messages you, when a request matches what you teach,
          and when your verification is decided.
        </EmptyState>
      ) : (
        <RowList>
          {items.map((n, i) => {
            const Icon = ICONS[n.kind] ?? Bell;
            const isUnread = !n.read_at;

            return (
              <Row key={n.id} index={i} className="flex items-start gap-4">
                {/* The unread rail: a start-edge bar in the primary colour. Shape
                    as well as colour, and the sr-only note below says it in words. */}
                {isUnread && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-4 start-1.5 w-1 rounded-full bg-primary"
                  />
                )}
                <span
                  aria-hidden="true"
                  className={cn(
                    'grid size-10 shrink-0 place-items-center rounded-full',
                    isUnread
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-surface-sunken text-muted-foreground ring-1 ring-border ring-inset',
                  )}
                >
                  <Icon className="size-4.5" />
                </span>

                <div className="min-w-0 flex-1">
                  <p className={cn('text-lg', isUnread ? 'font-semibold' : 'font-medium')}>
                    {n.url && isHashHref(n.url) ? (
                      // Plain <a> for a fragment URL — see `isHashHref`.
                      <a href={n.url} className="after:absolute after:inset-0 after:content-['']">
                        {n.title}
                      </a>
                    ) : n.url ? (
                      <Link
                        href={n.url}
                        className="after:absolute after:inset-0 after:content-['']"
                      >
                        {n.title}
                      </Link>
                    ) : (
                      n.title
                    )}
                  </p>
                  {n.body && (
                    <p className="mt-1 text-base leading-relaxed text-muted-foreground">{n.body}</p>
                  )}
                </div>

                <span className="shrink-0 pt-0.5 text-sm text-muted-foreground" data-tabular>
                  {timeAgo(n.created_at)}
                  {/* The visual "unread" cue is colour, weight and the rail, none of
                      which a screen reader conveys. This does. */}
                  {isUnread && <span className="sr-only"> · unread</span>}
                </span>
              </Row>
            );
          })}
        </RowList>
      )}
    </>
  );
}

function PageSkeleton() {
  return (
    <div className="flex flex-col">
      <HeaderSkeleton />
      <RowListSkeleton rows={6} action={false} />
    </div>
  );
}
