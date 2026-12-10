import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ScrollText, Search } from 'lucide-react';

import {
  AUDIT_PAGE_SIZE,
  getTeacherForTrail,
  listAuditEvents,
  type AdminAuditEvent,
} from '@/features/admin/queries';
import { requireStaff } from '@/lib/auth/guards';
import { formatDateTime } from '@/lib/format/date';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Input, Label, Select } from '@/shared/ui/field';
import { Skeleton } from '@/shared/ui/skeleton';
import { DocumentLink } from '@/shared/navigation/document-link';

import {
  EmptyState,
  ResultCount,
  Row,
  RowList,
  RowListSkeleton,
  Toolbar,
} from '../../../(dashboard)/_components/work-surface';

export const metadata: Metadata = {
  title: 'Audit log',
  robots: { index: false, follow: false },
};

/**
 * The audit trail (PRD F4, P0).
 *
 * `audit_log` is written by `createAction({ audit: true })` and by six SECURITY
 * DEFINER functions, and had **no reader at all** — no policy, no grant, and no
 * function — so the "immutable decision audit trail" the feature list promises
 * was real and completely unobservable. Two runbook steps ("check `audit_log`
 * for the window") described a capability nothing provided.
 *
 * Everything that makes this page safe lives in the database, not here:
 *
 *   - `audit_log` still has zero policies and zero client grants, so this page
 *     cannot write to the trail even by accident.
 *   - `read_audit_log()`'s result type has no `ip` and no `user_agent` column.
 *   - a moderator's call omits every row about a safeguarding report or
 *     contact message — by subject, and the legacy subject-less rows of the
 *     actions that touch them by name (0043); an admin's does not.
 *   - `before`/`after` payloads are redacted by `audit_payload_visible()` before
 *     they leave Postgres.
 *
 * See migration 0037 and `docs/04-data-model.md` §17. None of it is re-checked
 * in this file, deliberately — a template is not a security boundary.
 */
export default function AuditPage(props: PageProps<'/admin/audit'>) {
  return (
    <>
      <DashboardHeader
        overline="Records"
        title="Audit log"
        description="Every decision the platform recorded, newest first. Append-only: nothing on this page can change a row, and nobody — including an admin — has a way to delete one. Times are UTC."
      />
      <Suspense fallback={<AuditSkeleton />}>
        <Trail searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

/**
 * The subject kinds the writers record.
 *
 * "Teacher" is not the literal `scholar` subject — only document expiry is filed
 * under that. `read_audit_log()` reads `scholar` as the teacher's whole trail:
 * verification requests and decisions, suspensions, expiry and listing changes
 * (migration 0043). Before that, a teacher's History link from `/admin/scholars`
 * showed one kind of event in four, and usually an empty page.
 */
const SUBJECT_TYPES = [
  { value: '', label: 'Any subject' },
  { value: 'scholar', label: 'Teacher (whole history)' },
  { value: 'verification_request', label: 'Verification request' },
  { value: 'profile', label: 'Account' },
  { value: 'report', label: 'Report' },
  { value: 'review', label: 'Review' },
  { value: 'request', label: 'Request' },
  { value: 'contact_message', label: 'Contact message' },
  { value: 'rate_limits', label: 'Rate limits' },
] as const;

async function Trail({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Layer two of three. The proxy rewrote non-staff to /403 before routing, and
  // `read_audit_log()` raises 42501 for a non-staff caller regardless — the gate
  // is in the function so that a page which forgot this line still cannot read
  // the trail.
  const ctx = await requireStaff('/admin/audit');

  const params = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

  const action = first(params.action)?.trim() || undefined;
  const subjectType = first(params.subject)?.trim() || undefined;
  const subjectId = first(params.subjectId)?.trim() || undefined;
  const beforeRaw = first(params.before);
  // A cursor arriving as junk must not become `NaN` in an RPC argument.
  const before = beforeRaw && /^\d+$/.test(beforeRaw) ? Number(beforeRaw) : undefined;

  const [{ events, hasMore }, teacher] = await Promise.all([
    listAuditEvents({ action, subjectType, subjectId, before }),
    subjectType === 'scholar' && subjectId ? getTeacherForTrail(subjectId) : null,
  ]);

  const filtered = Boolean(action || subjectType || subjectId);
  const olderHref = hasMore
    ? auditUrl({ action, subject: subjectType, subjectId, before: events.at(-1)?.id })
    : null;

  return (
    <div className="flex flex-col gap-6">
      {subjectType === 'scholar' && subjectId && (
        <div className="flex flex-col gap-1">
          <h2 className="type-h3">
            {teacher ? `History for ${teacher.name}` : 'History for an unknown teacher'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {teacher ? (
              <>
                Verification submissions and decisions, suspensions, document expiry and listing
                changes for <span className="font-mono">{teacher.slug}</span>.
              </>
            ) : (
              'No teacher profile has that id, so this trail can only hold events about a removed profile.'
            )}
          </p>
        </div>
      )}

      {/* A GET form, so every view of the trail is a URL somebody can paste into
          a support thread — which is what `docs/10` §4 asks of every table. */}
      <Toolbar className="justify-start">
        <form action="/admin/audit" className="flex flex-wrap items-end gap-3">
          {subjectId && <input type="hidden" name="subjectId" value={subjectId} />}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="audit-action">Action</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="audit-action"
                name="action"
                defaultValue={action ?? ''}
                placeholder="verification"
                className="h-10 w-56 ps-10 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="audit-subject">Subject</Label>
            <Select
              id="audit-subject"
              name="subject"
              defaultValue={subjectType ?? ''}
              className="h-10 w-48 text-sm"
            >
              {SUBJECT_TYPES.map((s) => (
                <option key={s.value || 'any'} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>

          <Button type="submit" variant="neutral" size="sm" className="h-10">
            Filter
          </Button>
          {filtered && (
            <Button asChild variant="ghost" size="sm" className="h-10">
              {/* A plain anchor, not <Link> — see the note above `ClearFiltersLink`. */}
              <ClearFiltersLink>Clear</ClearFiltersLink>
            </Button>
          )}
        </form>
      </Toolbar>

      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        Action matches the start of any part of the name, so{' '}
        <code className="font-mono">verification</code> covers approve, reject and expiry, and{' '}
        <code className="font-mono">report</code> finds both a report raised,{' '}
        <code className="font-mono">moderation.report</code>, and a report decided,{' '}
        <code className="font-mono">report.actioned</code>. Network identifiers are deliberately not
        shown: they are in the table and not in the reader&rsquo;s return type, so an incident
        investigation reads them from the database rather than from this page.
        {ctx.role === 'moderator' && (
          <>
            {' '}
            Anything about a safeguarding report or contact message — who raised it, who handled it,
            and when — is recorded and visible to admins only: the same partition as the reports
            queue itself, enforced in the reader rather than by hiding a link.
          </>
        )}
      </p>

      {events.length === 0 ? (
        <EmptyTrail filtered={filtered} />
      ) : (
        <>
          <ResultCount>
            {events.length} {events.length === 1 ? 'event' : 'events'}
            {before ? ' on this page' : ' — the most recent first'}
          </ResultCount>

          <RowList as="ol">
            {events.map((event, i) => (
              <Row key={event.id} index={i} className="flex flex-col gap-2.5">
                <EventCard event={event} />
              </Row>
            ))}
          </RowList>

          <nav
            aria-label="Audit log pages"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5"
          >
            {before ? (
              <Button asChild variant="neutral" size="sm">
                <DocumentLink href={auditUrl({ action, subject: subjectType, subjectId })}>
                  Back to newest
                </DocumentLink>
              </Button>
            ) : (
              <span className="text-sm text-muted-foreground">
                Showing the newest {AUDIT_PAGE_SIZE} events that match.
              </span>
            )}

            {olderHref && (
              <Button asChild variant="neutral" size="sm">
                <DocumentLink href={olderHref}>Older</DocumentLink>
              </Button>
            )}
          </nav>
        </>
      )}
    </div>
  );
}

/**
 * A URL for the trail.
 *
 * Pagination is a keyset cursor rather than a page number, because the trail is
 * the one table that only ever grows and a total would force the whole matching
 * set to materialise on every page view (migration 0021's "page before you
 * expand"). `id` is a bigserial, so `before` is stable under concurrent writes
 * in a way `offset` is not — a new audit row while a moderator is on page two
 * would otherwise show them a row they had already read.
 */
function auditUrl(params: {
  action?: string;
  subject?: string;
  subjectId?: string;
  before?: number;
}): string {
  const search = new URLSearchParams();
  if (params.action) search.set('action', params.action);
  if (params.subject) search.set('subject', params.subject);
  if (params.subjectId) search.set('subjectId', params.subjectId);
  if (params.before !== undefined) search.set('before', String(params.before));
  const query = search.toString();
  return query ? `/admin/audit?${query}` : '/admin/audit';
}

/**
 * "Clear the filters" — a plain anchor, deliberately, and this is the one place in
 * the app that needs one.
 *
 * A `<Link href="/admin/audit">` here **does not navigate**. Measured, deterministic,
 * 0 of 8 attempts against a production build: the click reaches the anchor, Next's
 * handler calls `preventDefault`, the RSC request for the destination goes out and
 * answers 200 in 85 ms — and `history.pushState` is never called, the URL never
 * changes and the rendered content never changes. No console error, no page error,
 * no pending Suspense reveal (`$RB.length === 0`).
 *
 * It is a **size threshold on the destination render**, not a fault in this markup.
 * Bisected against a live server: removing the event list makes it navigate 4/4;
 * removing only the `<time>` element, or swapping `<dl>/<dt>/<dd>` for
 * `<div>/<span>/<span>`, leaves it at 0/4; and simply dropping `AUDIT_PAGE_SIZE`
 * from 40 to 5 — same components, same markup, fewer rows — makes it 4/4 again. The
 * identical construction works on `/admin/scholars`, `/admin/users` and
 * `/admin/bookings`, which render 8 rows rather than 40. Navigating *away* from a
 * filtered audit URL to a different route is fine; it is only the same-route,
 * query-stripping transition into the full list that never commits.
 *
 * Two things were tried and rejected rather than left in as charms: `revalidatePath`
 * (irrelevant, and it over-invalidates), and shrinking the page size (that is tuning
 * an unexplained threshold, and the next twenty rows would cross it again).
 *
 * A document navigation cannot be swallowed by a router that is not involved in it.
 * It also costs nothing here: applying a filter on this page is already a native GET
 * form submission, so clearing one being a full navigation is consistent rather than
 * a regression, and it works with JavaScript unavailable. Kept narrow on purpose —
 * every other link in the console stays a `<Link>`.
 */
function ClearFiltersLink({ children }: { children: React.ReactNode }) {
  // eslint-disable-next-line @next/next/no-html-link-for-pages
  return <a href="/admin/audit">{children}</a>;
}

/** Families that describe a decision about a person, rather than housekeeping. */
const CONSEQUENTIAL = new Set([
  'verification',
  'user',
  'report',
  'moderation',
  'account',
  'review',
  'request',
]);

function EventCard({ event }: { event: AdminAuditEvent }) {
  const payload = [
    ...event.before.map((entry) => ({ ...entry, side: 'before' as const })),
    ...event.after.map((entry) => ({ ...entry, side: 'after' as const })),
  ];

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Badge
            size="lg"
            variant={CONSEQUENTIAL.has(event.family) ? 'primary' : 'neutral'}
            className="font-mono"
          >
            {event.action}
          </Badge>
          {event.subjectType && (
            <span className="text-sm text-muted-foreground">
              {event.subjectType}
              {event.subjectId && (
                <>
                  {' · '}
                  <span className="font-mono break-all">{event.subjectId}</span>
                </>
              )}
            </span>
          )}
        </div>

        {/* `<time>` with a machine-readable datetime, and a UTC render. An
              audit timestamp whose zone is implicit is a defect: the server's
              zone is not the reader's, and "14:02" means nothing without one. */}
        <time
          dateTime={event.createdAt}
          className="shrink-0 font-mono text-sm text-muted-foreground"
        >
          {formatUtc(event.createdAt)}
        </time>
      </div>

      <p className="text-sm">
        {event.actorName ? (
          <span className="font-medium">{event.actorName}</span>
        ) : (
          /* `actor_id` is null for the two writers where nobody acted: the
               nightly expiry sweep (a date did it) and any public action. Saying
               so is better than an empty column that reads as missing data. */
          <span className="text-muted-foreground">No signed-in actor</span>
        )}
      </p>

      {payload.length > 0 && (
        <dl className="flex flex-wrap gap-x-6 gap-y-1.5 rounded-lg bg-surface-sunken px-3 py-2.5">
          {payload.map((entry) => (
            // `dt` before `dd` within each group, which HTML requires — the
            // reverse shipped once in the marketing trust strip.
            <div key={`${entry.side}:${entry.key}`} className="flex min-w-0 flex-col">
              <dt className="text-sm text-muted-foreground">
                {entry.side === 'before' ? 'was · ' : ''}
                {entry.key}
              </dt>
              <dd className="text-sm break-words text-subtle-foreground">{entry.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

/**
 * UTC, stated. Not `toLocaleString()` with no zone: a Server Component renders
 * in the *server's* timezone, so the same row would read differently from
 * Mumbai and from a Vercel region in Virginia — in the one place on the platform
 * where "when exactly" is the whole point.
 */
function formatUtc(iso: string): string {
  // `lib/format/date` with the zone stated, which is the same guarantee this
  // function already made by hand: every function there requires an explicit zone,
  // so the class of bug cannot come back through a new call site.
  return formatDateTime(iso, 'UTC') ?? iso;
}

function EmptyTrail({ filtered }: { filtered: boolean }) {
  return (
    <EmptyState
      icon={<ScrollText />}
      title={filtered ? 'Nothing matches those filters' : 'No decisions recorded yet'}
      actions={
        filtered ? (
          <Button asChild variant="neutral">
            <ClearFiltersLink>Clear filters</ClearFiltersLink>
          </Button>
        ) : (
          <Button asChild variant="neutral">
            <Link href="/admin/verification">Open the verification queue</Link>
          </Button>
        )
      }
    >
      {filtered
        ? 'Action matches the start of any part of an action name — try a shorter word, or clear the filters and scan the whole trail.'
        : 'Verification decisions, suspensions, moderation outcomes and account erasures are written here as they happen. An empty trail on a new deployment is the correct state, not a broken query.'}
    </EmptyState>
  );
}

function AuditSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-3 rounded-xl border border-border bg-surface p-4 shadow-xs">
        <Skeleton className="h-16 w-56" />
        <Skeleton className="h-16 w-48" />
      </div>
      <RowListSkeleton rows={8} action={false} />
    </div>
  );
}
