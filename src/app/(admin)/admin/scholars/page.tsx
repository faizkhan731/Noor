import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { GraduationCap, Search } from 'lucide-react';

import {
  listScholars,
  type AdminScholar,
  type ListingStatus,
  type VerificationLevelFilter,
} from '@/features/admin/queries';
import { timeAgo } from '@/features/requests/components/request-card';
import { requireStaff } from '@/lib/auth/guards';
import { SanadBadge } from '@/shared/islamic/sanad-badge';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Input, Label, Select } from '@/shared/ui/field';

import {
  EmptyState,
  FilterTabs,
  ResultCount,
  Row,
  RowList,
  RowListSkeleton,
  Toolbar,
} from '../../../(dashboard)/_components/work-surface';
import { StarRating } from '@/shared/ui/star-rating';
import { DocumentLink } from '@/shared/navigation/document-link';

export const metadata: Metadata = {
  title: 'Teachers',
  robots: { index: false, follow: false },
};

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'listed', label: 'Listed' },
  { value: 'draft', label: 'Draft' },
  { value: 'unlisted', label: 'Unlisted' },
  { value: 'suspended', label: 'Suspended' },
] as const;

const LEVELS = [
  { value: '', label: 'Any level' },
  { value: 'unverified', label: 'Unverified' },
  { value: 'email_verified', label: 'Email verified' },
  { value: 'id_verified', label: 'ID verified' },
  { value: 'document_verified', label: 'Sanad verified' },
  { value: 'institution_endorsed', label: 'Institution endorsed' },
] as const;

const STATUS_TONE: Record<string, 'success' | 'neutral' | 'warning' | 'danger'> = {
  listed: 'success',
  draft: 'warning',
  unlisted: 'neutral',
  suspended: 'danger',
};

/**
 * All teachers, by listing (docs/10 §3).
 *
 * Distinct from `/admin/users`, which answers a question about *accounts*. This
 * one answers a question about *supply*: a draft profile stuck at 45%, a verified
 * scholar who unlisted themselves, a listed profile with no completed
 * engagements. None of those show up as a problem in a list of people, and all
 * three are the reason the supply funnel stalls.
 *
 * Read under the staff member's own session — `scholars_public_read` includes
 * `is_staff()`, so the unlisted and draft rows come back for staff and for nobody
 * else. There is deliberately no moderation control here: suspending is an action
 * against a *person*, and it already has one implementation on `/admin/users`
 * (`features/moderation`). A second entry point is how two `setSuspension`s came
 * to exist and drift in four ways.
 */
export default function AdminScholarsPage(props: PageProps<'/admin/scholars'>) {
  return (
    <>
      <DashboardHeader
        overline="Manage"
        title="Teachers"
        description="Every teacher profile, whatever its listing status. Only `listed` profiles appear in search — a draft or unlisted one is invisible to families."
      />
      <Suspense fallback={<ListSkeleton />}>
        <List searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function List({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaff('/admin/scholars');

  const params = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

  const statusRaw = first(params.status) ?? '';
  const levelRaw = first(params.level) ?? '';
  const q = first(params.q)?.trim() || undefined;

  // Validated against the tab lists rather than passed through: the filter
  // arguments are typed to the database's own enums, so an invented value is a
  // type error here instead of a PostgREST 400 at render time.
  const status = STATUS_TABS.some((t) => t.value && t.value === statusRaw)
    ? (statusRaw as ListingStatus)
    : undefined;
  const level = LEVELS.some((l) => l.value && l.value === levelRaw)
    ? (levelRaw as VerificationLevelFilter)
    : undefined;

  const scholars = await listScholars({ status, level, q });
  const filtered = Boolean(status || level || q);

  return (
    <div className="flex flex-col gap-6">
      <Toolbar>
        <FilterTabs
          label="Filter by listing status"
          items={STATUS_TABS.map((t) => ({
            key: t.value || 'all',
            href: t.value ? `/admin/scholars?status=${t.value}` : '/admin/scholars',
            label: t.label,
            active: statusRaw === t.value,
          }))}
        />

        <form action="/admin/scholars" className="flex flex-wrap items-end gap-2">
          {status && <input type="hidden" name="status" value={status} />}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="scholar-level">Sanad level</Label>
            <Select
              id="scholar-level"
              name="level"
              defaultValue={levelRaw}
              className="h-10 w-48 text-sm"
            >
              {LEVELS.map((l) => (
                <option key={l.value || 'any'} value={l.value}>
                  {l.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="scholar-q">Slug</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="scholar-q"
                name="q"
                defaultValue={q ?? ''}
                placeholder="hafiz-bilal"
                className="h-10 w-52 ps-10 text-sm"
              />
            </div>
          </div>
          <Button type="submit" variant="outline" size="sm" className="h-10">
            Filter
          </Button>
          {filtered && (
            <Button asChild variant="ghost" size="sm" className="h-10">
              <DocumentLink href="/admin/scholars">Clear</DocumentLink>
            </Button>
          )}
        </form>
      </Toolbar>

      <ResultCount>
        {scholars.length} {scholars.length === 1 ? 'teacher' : 'teachers'}
        {scholars.length === 60 && ' (showing the 60 most recent)'}
      </ResultCount>

      {scholars.length === 0 ? (
        <Empty filtered={filtered} />
      ) : (
        <RowList>
          {scholars.map((s, i) => (
            <Row
              key={s.id}
              index={i}
              className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3"
            >
              <ScholarRow scholar={s} />
            </Row>
          ))}
        </RowList>
      )}
    </div>
  );
}

function ScholarRow({ scholar }: { scholar: AdminScholar }) {
  const place = [scholar.cityName, scholar.stateName].filter(Boolean).join(', ');

  return (
    <>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{scholar.fullName}</span>
          <Badge variant={STATUS_TONE[scholar.status] ?? 'neutral'} size="sm" dot>
            {scholar.status}
          </Badge>
          <SanadBadge level={scholar.verificationLevel} size="sm" />
          {scholar.suspended && (
            <Badge variant="danger" size="sm">
              account suspended
            </Badge>
          )}
          {scholar.ratingCount > 0 && (
            <span className="flex items-center gap-1.5">
              <StarRating value={scholar.ratingAvg} starClassName="size-3" />
              <span className="text-xs text-muted-foreground">
                {scholar.ratingAvg.toFixed(1)} ({scholar.ratingCount})
              </span>
            </span>
          )}
        </div>

        {scholar.headline && (
          <p className="mt-1 truncate text-sm text-subtle-foreground">{scholar.headline}</p>
        )}

        <p className="mt-1 text-xs text-muted-foreground">
          <span className="font-mono">{scholar.slug}</span>
          {place && ` · ${place}`}
          {` · ${scholar.completionScore}% complete`}
          {` · ${scholar.completedBookings} completed`}
          {` · joined ${timeAgo(scholar.createdAt)}`}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {/* Only a listed profile has a public URL that resolves; linking to one
              that 404s would be worse than not linking. */}
        {scholar.status === 'listed' && (
          <Button asChild variant="ghost" size="sm">
            {/*
                `prefetch={false}` on every per-row link in this console, and it is a
                correctness fix as much as a performance one.

                Sixty rows carry up to a hundred and twenty links, all in or near the
                viewport, and the default `prefetch="auto"` fires an RSC request per
                link — measured at ~57 `_rsc` requests for a single load of this page
                with only eight rows seeded. `next start` serves HTTP/1.1, so the burst
                saturates the browser's six-connection pool, and a click made while it
                drains is **silently lost**: the anchor receives it, Next calls
                preventDefault, and `pushState` never happens. Measured before the fix:
                this page navigated on 1 of 6 tab clicks against 6 of 6 for
                `/admin/bookings`, which had finished its burst by then.

                Nobody opens sixty profiles from a management table, so the prefetch was
                buying nothing and costing every other navigation on the page.
              */}
            <Link href={`/scholars/${scholar.slug}`} prefetch={false}>
              View profile
            </Link>
          </Button>
        )}
        <Button asChild variant="outline" size="sm">
          <Link href={`/admin/audit?subject=scholar&subjectId=${scholar.id}`} prefetch={false}>
            History
          </Link>
        </Button>
      </div>
    </>
  );
}

function Empty({ filtered }: { filtered: boolean }) {
  return (
    <EmptyState
      icon={<GraduationCap />}
      title={filtered ? 'No teacher matches those filters' : 'No teacher profiles yet'}
      actions={
        filtered ? (
          <Button asChild variant="outline">
            <DocumentLink href="/admin/scholars">Clear filters</DocumentLink>
          </Button>
        ) : (
          <Button asChild variant="outline">
            <Link href="/admin/users?role=scholar">See teacher accounts</Link>
          </Button>
        )
      }
    >
      {filtered
        ? 'Try a broader listing status, or clear the Sanad level — an unverified draft will not appear under a verified filter.'
        : 'Profiles appear here the moment somebody starts onboarding, before they are anywhere near publishable. An empty list means nobody has begun.'}
    </EmptyState>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div
        aria-hidden="true"
        className="h-24 rounded-xl border border-border bg-surface shadow-xs"
      />
      <RowListSkeleton rows={8} />
    </div>
  );
}
