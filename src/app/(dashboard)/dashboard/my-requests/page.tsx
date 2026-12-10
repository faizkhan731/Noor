import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ClipboardList, Plus, Users } from 'lucide-react';

import { timeAgo } from '@/features/requests/components/request-card';
import { getMyRequests } from '@/features/requests/queries';
import { requireUser } from '@/lib/auth/guards';
import { REQUEST_STATUSES } from '@/config/site';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge, type BadgeProps } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';

import {
  EmptyState,
  ResultCount,
  Row,
  RowList,
  RowListSkeleton,
} from '../../_components/work-surface';

export const metadata: Metadata = {
  title: 'My requests',
  robots: { index: false, follow: false },
};

export default function MyRequestsPage() {
  return (
    <>
      <DashboardHeader
        overline="Your needs"
        title="My requests"
        description="What you have asked for, and who has replied."
      >
        <Button asChild>
          <Link href="/dashboard/my-requests/new">
            <Plus aria-hidden="true" />
            Post a request
          </Link>
        </Button>
      </DashboardHeader>

      <Suspense fallback={<ListSkeleton />}>
        <List />
      </Suspense>
    </>
  );
}

async function List() {
  // `authenticated`, not `seeker`: a teacher can also be looking for someone to
  // teach their own children, and gating this on role would lock them out of
  // their own posts.
  const ctx = await requireUser('/dashboard/my-requests');
  const requests = await getMyRequests(ctx.user.id);

  if (requests.length === 0) {
    return (
      <EmptyState
        icon={<ClipboardList />}
        title="You have not posted anything yet"
        actions={
          <>
            <Button asChild>
              <Link href="/dashboard/my-requests/new">Post a request</Link>
            </Button>
            <Button asChild variant="neutral">
              <Link href="/scholars">Search teachers instead</Link>
            </Button>
          </>
        }
      >
        Say what you need once and matching teachers are notified — you do not have to search
        through profiles. Your city is shown; your number and address never are.
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ResultCount>
        {requests.length} {requests.length === 1 ? 'request' : 'requests'}
      </ResultCount>
      <RowList>
        {requests.map((r, i) => {
          const meta = REQUEST_STATUSES[r.status];
          return (
            <Row key={r.id} index={i} className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-medium">
                    <Link
                      href={`/dashboard/my-requests/${r.id}`}
                      className="after:absolute after:inset-0 after:content-['']"
                    >
                      {r.title}
                    </Link>
                  </h2>
                  {/* A takedown replaces the status rather than sitting beside
                      it: "Open · Removed" would read as a contradiction, and
                      what matters to the poster is that teachers cannot see it. */}
                  {r.removedAt ? (
                    <Badge variant="danger" dot>
                      Removed from the board
                    </Badge>
                  ) : (
                    <Badge variant={meta.tone as BadgeProps['variant']} dot>
                      {meta.label}
                    </Badge>
                  )}
                </div>

                {r.serviceNames.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5">
                    {r.serviceNames.slice(0, 4).map((name) => (
                      <li key={name}>
                        <Badge variant="outline" size="sm">
                          {name}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}

                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-muted-foreground">
                  <span>Posted {timeAgo(r.createdAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{r.reference}</span>
                </p>
              </div>

              <span
                className={
                  r.applicationCount > 0
                    ? 'inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-primary-subtle px-3 py-1 text-base font-medium text-primary-subtle-foreground sm:self-center'
                    : 'inline-flex shrink-0 items-center gap-1.5 self-start text-base text-muted-foreground sm:self-center'
                }
              >
                <Users className="size-4" aria-hidden="true" />
                {r.applicationCount === 0
                  ? 'No replies yet'
                  : `${r.applicationCount} ${r.applicationCount === 1 ? 'reply' : 'replies'}`}
              </span>
            </Row>
          );
        })}
      </RowList>
    </div>
  );
}

function ListSkeleton() {
  return <RowListSkeleton rows={4} />;
}
