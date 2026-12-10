import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ClipboardList, History, Search, Users } from 'lucide-react';

import { listRequests } from '@/features/admin/queries';
import { RequestTakedownControl } from '@/features/moderation/components/request-takedown-control';
import { timeAgo } from '@/features/requests/components/request-card';
import { requireStaff } from '@/lib/auth/guards';
import { formatDayShort } from '@/lib/format/date';
import { REQUEST_AUDIENCES, REQUEST_STATUSES } from '@/config/site';
import { DashboardHeader } from '@/shared/layout/page-header';
import { DocumentLink } from '@/shared/navigation/document-link';
import { Badge, type BadgeProps } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/field';

import {
  EmptyState,
  FilterTabs,
  ResultCount,
  Row,
  RowList,
  RowListSkeleton,
  Toolbar,
} from '../../../(dashboard)/_components/work-surface';

export const metadata: Metadata = {
  title: 'Requests',
  robots: { index: false, follow: false },
};

const AUDIENCE_LABEL = Object.fromEntries(REQUEST_AUDIENCES.map((a) => [a.value, a.label]));

/**
 * Oversight of the request board, and the takedown that goes with it.
 *
 * This page used to be read-only and said "takedowns go through moderation" —
 * but there was no moderation path for a request at all: `request` was not a
 * reportable subject, and staff cannot UPDATE `requests` under RLS. Both now
 * exist (migration 0046). A takedown here or from a report goes through the one
 * function, `moderate_request()`, which requires a reason, writes
 * `request.remove` / `request.restore` to the audit trail and tells the poster —
 * without the reason — that their request is off the board. Nothing is deleted:
 * a removed request keeps its applications, and restoring it loses nothing.
 *
 * Note what is not fetched: `seeker_id`. Watching the board does not require
 * knowing who posted what, and the query keeps it that way.
 */
export default function AdminRequestsPage(props: PageProps<'/admin/requests'>) {
  return (
    <>
      <DashboardHeader
        overline="Manage"
        title="Requests"
        description="Everything posted to the board, newest first. Taking one down hides it from teachers and stops new replies; the reason is recorded in the audit log, and the poster is told only that it was removed."
      />
      <Suspense fallback={<ListSkeleton />}>
        <List searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

const TABS = [
  { value: '', label: 'Everything' },
  { value: 'removed', label: 'Taken down' },
] as const;

async function List({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaff('/admin/requests');

  const params = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const view = first(params.view) === 'removed' ? 'removed' : '';
  const q = first(params.q)?.trim() || undefined;

  const requests = await listRequests({ q, removed: view === 'removed' });
  const filtered = Boolean(q || view);

  return (
    <div className="flex flex-col gap-6">
      <Toolbar className="items-center">
        <FilterTabs
          label="Filter requests"
          items={TABS.map((t) => ({
            key: t.value || 'all',
            href: t.value ? `/admin/requests?view=${t.value}` : '/admin/requests',
            label: t.label,
            active: view === t.value,
          }))}
        />

        {/* A GET form, so a search is a URL — which is how a report card links
            straight to the request it is about. */}
        <form action="/admin/requests" className="flex w-full gap-2 sm:w-auto">
          {view && <input type="hidden" name="view" value={view} />}
          <div className="relative flex-1 sm:flex-none">
            <Search
              className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              name="q"
              defaultValue={q ?? ''}
              placeholder="Title or RQ- reference"
              aria-label="Search requests by title or reference"
              className="h-10 w-full ps-10 text-sm sm:w-64"
            />
          </div>
          <Button type="submit" variant="neutral" size="sm" className="h-10">
            Search
          </Button>
        </form>
      </Toolbar>

      {requests.length === 0 ? (
        <EmptyState
          icon={<ClipboardList />}
          title={
            filtered
              ? view === 'removed' && !q
                ? 'Nothing has been taken down'
                : 'No request matches that'
              : 'Nothing has been posted yet'
          }
          actions={
            filtered ? (
              <Button asChild variant="neutral">
                <DocumentLink href="/admin/requests">Show every request</DocumentLink>
              </Button>
            ) : undefined
          }
        >
          {filtered
            ? 'Search matches a title or an exact RQ- reference, among the sixty most recent requests.'
            : 'Requests appear here the moment a seeker posts one. Reported ones also reach the moderation queue, where actioning a report can take the request down.'}
        </EmptyState>
      ) : (
        <>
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
                  id={`request-${r.id}`}
                  index={i}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3"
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
                      {r.removedAt && (
                        <Badge variant="danger" size="sm" dot>
                          taken down
                        </Badge>
                      )}
                      {/* Flagged because it is the one audience with a
                          safeguarding consequence: only Sanad-verified teachers
                          can reply (PRD TS-2). */}
                      {r.audience === 'children' && (
                        <Badge variant="warning" size="sm">
                          children
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      <span className="font-mono">{r.reference}</span>
                      {' · '}
                      {AUDIENCE_LABEL[r.audience] ?? r.audience}
                      {r.cityName ? ` · ${r.cityName}` : ' · online'}
                      {' · '}
                      {timeAgo(r.createdAt)}
                      {r.removedAt && ` · taken down ${formatDayShort(r.removedAt)}`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 pe-2 text-sm text-muted-foreground">
                      <Users className="size-4" aria-hidden="true" />
                      {r.applicationCount} {r.applicationCount === 1 ? 'reply' : 'replies'}
                    </span>
                    {/* The reason lives in the audit row, not on the request
                        (its poster reads every column of it). Cross-route, so a
                        `<Link>` would do; a plain anchor keeps this list free of
                        prefetches, the same as the other console tables. */}
                    <Button asChild variant="ghost" size="sm">
                      <DocumentLink href={`/admin/audit?subject=request&subjectId=${r.id}`}>
                        <History aria-hidden="true" />
                        History<span className="sr-only"> of “{r.title}”</span>
                      </DocumentLink>
                    </Button>
                    <RequestTakedownControl
                      requestId={r.id}
                      title={r.title}
                      removed={r.removedAt !== null}
                    />
                  </div>
                </Row>
              );
            })}
          </RowList>
        </>
      )}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div
        aria-hidden="true"
        className="h-16 rounded-xl border border-border bg-surface shadow-xs"
      />
      <RowListSkeleton rows={8} />
    </div>
  );
}
