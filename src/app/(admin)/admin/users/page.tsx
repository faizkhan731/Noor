import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Search, Users } from 'lucide-react';

import { SuspendControl } from '@/features/moderation/components/suspend-control';
import { listPeople } from '@/features/admin/queries';
import { timeAgo } from '@/features/requests/components/request-card';
import { requireStaff } from '@/lib/auth/guards';
import { SanadBadge } from '@/shared/islamic/sanad-badge';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/field';
import { DocumentLink } from '@/shared/navigation/document-link';

import {
  EmptyState,
  FilterTabs,
  initials,
  ResultCount,
  Row,
  RowList,
  RowListSkeleton,
  Toolbar,
} from '../../../(dashboard)/_components/work-surface';

export const metadata: Metadata = {
  title: 'People',
  robots: { index: false, follow: false },
};

const TABS = [
  { value: '', label: 'Everyone' },
  { value: 'scholar', label: 'Teachers' },
  { value: 'seeker', label: 'Seekers' },
  { value: 'suspended', label: 'Suspended' },
] as const;

/**
 * People management.
 *
 * The column list in `listPeople()` deliberately omits `phone`,
 * `date_of_birth` and `address_line`. Staff *can* read those under
 * `profiles_select_self` — the restraint is in what we ask for, not in what the
 * policy allows, because a moderator handling a report has no need for a
 * seeker's home address and the cheapest way to guarantee it is not on screen
 * is not to fetch it.
 */
export default function AdminUsersPage(props: PageProps<'/admin/users'>) {
  return (
    <>
      <DashboardHeader
        overline="Manage"
        title="People"
        description="Everyone with an account. Suspending unlists a teacher and ends their session."
      />
      <Suspense fallback={<ListSkeleton />}>
        <People searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function People({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaff('/admin/users');

  const params = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const role = first(params.role) ?? '';
  const q = first(params.q)?.trim() || undefined;

  const people = await listPeople({
    role: role === 'scholar' || role === 'seeker' || role === 'suspended' ? role : undefined,
    q,
  });

  return (
    <div className="flex flex-col gap-6">
      <Toolbar className="items-center">
        <FilterTabs
          label="Filter by role"
          items={TABS.map((t) => ({
            key: t.value || 'all',
            href: t.value ? `/admin/users?role=${t.value}` : '/admin/users',
            label: t.label,
            active: role === t.value,
          }))}
        />

        {/* A GET form, so the search is a plain URL — shareable, and it works
            with JavaScript unavailable. */}
        <form action="/admin/users" className="flex w-full gap-2 sm:w-auto">
          {role && <input type="hidden" name="role" value={role} />}
          <div className="relative flex-1 sm:flex-none">
            <Search
              className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              name="q"
              defaultValue={q ?? ''}
              placeholder="Search by name"
              aria-label="Search people by name"
              className="h-10 w-full ps-10 text-sm sm:w-56"
            />
          </div>
          <Button type="submit" variant="neutral" size="sm" className="h-10">
            Search
          </Button>
        </form>
      </Toolbar>

      <ResultCount>
        {people.length} {people.length === 1 ? 'person' : 'people'}
        {people.length === 60 && ' (showing the 60 most recent)'}
      </ResultCount>

      {people.length === 0 ? (
        // B8: an arch motif and a next action. "Nobody matches that." reads the
        // same whether the filter is wrong or the platform is empty, and offers
        // no way out of either.
        <EmptyState
          icon={<Users />}
          title="Nobody matches that"
          actions={
            <>
              <Button asChild variant="neutral">
                <DocumentLink href="/admin/users">Clear the filters</DocumentLink>
              </Button>
              <Button asChild variant="ghost">
                <Link href="/admin/scholars">Search teacher profiles instead</Link>
              </Button>
            </>
          }
        >
          Search matches on the full name only, and the list is capped at the sixty most recent
          accounts — so a narrow search over a busy week can come back empty even though the person
          exists.
        </EmptyState>
      ) : (
        <RowList>
          {people.map((p, i) => (
            <Row
              key={p.id}
              index={i}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <span
                  aria-hidden="true"
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-sunken font-display text-sm text-subtle-foreground ring-1 ring-border ring-inset"
                >
                  {initials(p.fullName)}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{p.fullName}</span>
                    {p.roles.includes('admin') && (
                      <Badge variant="gold" size="sm">
                        admin
                      </Badge>
                    )}
                    {p.roles.includes('moderator') && (
                      <Badge variant="gold" size="sm">
                        moderator
                      </Badge>
                    )}
                    {p.scholar && (
                      <>
                        <Badge variant="primary" size="sm">
                          teacher
                        </Badge>
                        <SanadBadge level={p.scholar.verificationLevel} size="sm" />
                      </>
                    )}
                    {p.suspendedAt && (
                      <Badge variant="danger" size="sm" dot>
                        suspended
                      </Badge>
                    )}
                  </div>

                  <p className="mt-1 text-sm text-muted-foreground">
                    Joined {timeAgo(p.createdAt)}
                    {p.scholar &&
                      ` · profile ${p.scholar.status} · ${p.scholar.completionScore}% complete`}
                    {p.suspendedReason && ` · ${p.suspendedReason}`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {p.scholar && p.scholar.status === 'listed' && (
                  <Button asChild variant="ghost" size="sm">
                    {/* No prefetch — see the note on the equivalent link in
                        `/admin/scholars`. */}
                    <Link href={`/scholars/${p.scholar.slug}`} prefetch={false}>
                      View profile
                    </Link>
                  </Button>
                )}
                <SuspendControl
                  userId={p.id}
                  name={p.fullName}
                  suspended={p.suspendedAt !== null}
                />
              </div>
            </Row>
          ))}
        </RowList>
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
