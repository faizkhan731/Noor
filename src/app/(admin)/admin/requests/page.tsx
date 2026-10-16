import type { Metadata } from 'next';
import { Suspense } from 'react';

import { listRequests } from '@/features/admin/queries';
import { timeAgo } from '@/features/requests/components/request-card';
import { requireStaff } from '@/lib/auth/guards';
import { REQUEST_AUDIENCES, REQUEST_STATUSES } from '@/config/site';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge, type BadgeProps } from '@/shared/ui/badge';
import { ClipboardList, Users } from 'lucide-react';

import {
  EmptyState,
  ResultCount,
  Row,
  RowList,
  RowListSkeleton,
} from '../../../(dashboard)/_components/work-surface';

export const metadata: Metadata = {
  title: 'Requests',
  robots: { index: false, follow: false },
};

const AUDIENCE_LABEL = Object.fromEntries(REQUEST_AUDIENCES.map((a) => [a.value, a.label]));

/**
 * Oversight of the request board.
 *
 * Read-only, deliberately. Requests belong to the people who posted them, and a
 * moderator who needs one taken down has the reports queue — which records who
 * decided what and why. A delete button here would be an unaudited hole in that
 * process.
 *
 * Note what is not fetched: `seeker_id`. Watching the board does not require
 * knowing who posted what, and the query keeps it that way.
 */
export default function AdminRequestsPage() {
  return (
    <>
      <DashboardHeader
        overline="Manage"
        title="Requests"
        description="Everything posted to the board, newest first. Read-only — takedowns go through moderation so they are recorded."
      />
      <Suspense fallback={<ListSkeleton />}>
        <List />
      </Suspense>
    </>
  );
}

async function List() {
  await requireStaff('/admin/requests');
  const requests = await listRequests();

  if (requests.length === 0) {
    return (
      <EmptyState icon={<ClipboardList />} title="Nothing has been posted yet">
        Requests appear here the moment a seeker posts one. The board is read-only from this
        console; takedowns go through moderation.
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ResultCount>
        {requests.length} {requests.length === 1 ? 'request' : 'requests'}
        {requests.length === 60 && ' (showing the 60 most recent)'}
      </ResultCount>

      <RowList>
        {requests.map((r, i) => {
          const status = REQUEST_STATUSES[r.status as keyof typeof REQUEST_STATUSES];
          return (
            <Row
              key={r.id}
              index={i}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{r.title}</span>
                  <Badge
                    variant={(status?.tone ?? 'neutral') as BadgeProps['variant']}
                    size="sm"
                    dot
                  >
                    {status?.label ?? r.status}
                  </Badge>
                  {/* Flagged because it is the one audience with a
                      safeguarding consequence: only Sanad-verified teachers
                      can reply (PRD TS-2). */}
                  {r.audience === 'children' && (
                    <Badge variant="warning" size="sm">
                      children
                    </Badge>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  <span className="font-mono">{r.reference}</span>
                  {' · '}
                  {AUDIENCE_LABEL[r.audience] ?? r.audience}
                  {r.cityName ? ` · ${r.cityName}` : ' · online'}
                  {' · '}
                  {timeAgo(r.createdAt)}
                </p>
              </div>

              <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                <Users className="size-4" aria-hidden="true" />
                {r.applicationCount} {r.applicationCount === 1 ? 'reply' : 'replies'}
              </span>
            </Row>
          );
        })}
      </RowList>
    </div>
  );
}

function ListSkeleton() {
  return <RowListSkeleton rows={8} action={false} />;
}
