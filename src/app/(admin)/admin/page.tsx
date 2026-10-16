import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  ClipboardCheck,
  ClipboardList,
  Handshake,
  Mail,
  ShieldAlert,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';

import { getAdminStats } from '@/features/admin/queries';
import { getContactMessages, getOpenReportCounts } from '@/features/moderation/queries';
import { getVerificationQueue, slaBand } from '@/features/verification/queries';
import { requireStaff } from '@/lib/auth/guards';
import { cn } from '@/lib/utils/cn';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge } from '@/shared/ui/badge';
import { Stagger } from '@/shared/motion/stagger';
import { Card, CardContent, CardIcon } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

import {
  HeaderSkeleton,
  PanelHeading,
  StatTile,
  StatTileSkeleton,
} from '../../(dashboard)/_components/work-surface';

export const metadata: Metadata = {
  title: 'Admin',
  robots: { index: false, follow: false },
};

/**
 * The staff overview.
 *
 * It used to be a door with two cards on it, because the queue pages had shipped
 * with nothing linking to them. Navigation now lives in the sidebar, so this
 * page can do the job its name implies: say what state the platform is in, and
 * put the numbers that need acting on today at the top.
 *
 * `requireStaff()` reads cookies, so everything below sits inside a Suspense
 * boundary and the chrome still prerenders. Cache Components fails the build
 * otherwise, and it is right to: a whole page blocked on an auth round trip is a
 * whole page the user waits for.
 */
export default function AdminPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminContent />
    </Suspense>
  );
}

async function AdminContent() {
  // Layer two of three. Proxy rewrote non-staff to /403 before routing, and RLS
  // would refuse the underlying data regardless.
  const ctx = await requireStaff('/admin');

  const [stats, queue, reports, contact] = await Promise.all([
    getAdminStats(),
    getVerificationQueue(),
    getOpenReportCounts(),
    getContactMessages(),
  ]);

  const breaching = queue.filter((i) => slaBand(i.hoursWaiting) !== 'ok').length;
  const contactSafeguarding = contact.filter((m) => m.topic === 'safeguarding').length;

  return (
    <>
      {/*
        "Admin overview", not "Overview". The metadata title is "Admin", the
        sidebar is the only other thing naming this console, and a bare
        "Overview" is the first thing a screen-reader user hears on landing —
        an overview of what? It is also what `04-admin-verification.spec.ts`
        and `05-auth-and-access.spec.ts` assert as the admin home's h1; M9
        renamed the heading and left both specs failing.
      */}
      <DashboardHeader
        overline="Staff console"
        title="Admin overview"
        description="Where the platform stands, and what is waiting on someone."
      >
        <Badge variant="gold" size="lg">
          Signed in as {ctx.role}
        </Badge>
      </DashboardHeader>

      <div className="flex flex-col gap-10">
        {/* Actionable first. Everything below this row is context; these three
            are work. */}
        <section aria-labelledby="work-heading" className="flex flex-col gap-4">
          <PanelHeading id="work-heading" title="Waiting on someone" />
          <Stagger className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" itemClassName="h-full">
            <ActionCard
              href="/admin/verification"
              icon={<ClipboardCheck className="size-5" aria-hidden="true" />}
              title="Verification queue"
              count={queue.length}
              unit="waiting"
              alert={
                breaching > 0
                  ? `${breaching} past the 48-hour target`
                  : queue.length > 0
                    ? 'All within the 48-hour target'
                    : null
              }
              alertTone={breaching > 0 ? 'danger' : 'muted'}
              blurb="Certificates submitted by scholars, checked by hand against the issuing institution."
            />

            <ActionCard
              href="/admin/reports"
              icon={<ShieldAlert className="size-5" aria-hidden="true" />}
              title="Moderation"
              count={reports.open}
              unit="open"
              alert={reports.safeguarding > 0 ? `${reports.safeguarding} safeguarding` : null}
              alertTone="danger"
              blurb="Reports raised on profiles, reviews and messages."
            />

            <ActionCard
              href="/admin/messages"
              icon={<Mail className="size-5" aria-hidden="true" />}
              title="Contact inbox"
              count={contact.length}
              unit="open"
              alert={contactSafeguarding > 0 ? `${contactSafeguarding} safeguarding` : null}
              alertTone="danger"
              blurb="Messages from the public contact form. Safeguarding topics are visible to admins only."
            />
          </Stagger>
        </section>

        <section aria-labelledby="platform-heading" className="flex flex-col gap-4">
          <PanelHeading id="platform-heading" title="The platform" />
          <Stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" itemClassName="h-full">
            <StatTile
              icon={<Users />}
              value={stats.totalScholars}
              label="Teachers"
              sub={`${stats.listedScholars} listed`}
            />
            <StatTile
              icon={<BadgeCheck />}
              value={stats.verifiedScholars}
              label="Sanad verified"
              sub={
                stats.totalScholars > 0
                  ? `${Math.round((stats.verifiedScholars / stats.totalScholars) * 100)}% of teachers`
                  : 'None yet'
              }
            />
            <StatTile
              icon={<Users />}
              value={stats.totalSeekers}
              label="Seekers"
              sub="Accounts without a teacher profile"
            />
            <StatTile
              icon={<UserPlus />}
              value={stats.newThisWeek}
              label="New this week"
              sub="Registrations in the last 7 days"
            />
            <StatTile
              icon={<ClipboardList />}
              value={stats.openRequests}
              label="Open requests"
              sub="Live on the board"
            />
            <StatTile
              icon={<Handshake />}
              value={stats.liveBookings}
              label="Live engagements"
              sub="Pending, accepted or in progress"
            />
            <StatTile
              icon={<Handshake />}
              value={stats.completedBookings}
              label="Completed"
              sub="All time"
            />
            <StatTile
              icon={<TrendingUp />}
              value={0}
              label="Revenue"
              /* Shown at zero and labelled, rather than omitted. Noor takes no
                 commission yet; a missing tile would read as a broken query, and
                 an invented number would be worse. */
              sub="Not yet charging"
              muted
            />
          </Stagger>
        </section>

        <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
          Safeguarding reports are visible to <code className="font-mono">admin</code> only, and the
          partition is enforced by RLS rather than by hiding a navigation link — a{' '}
          <code className="font-mono">moderator</code> reading this page sees a count that already
          excludes them.
        </p>
      </div>
    </>
  );
}

function ActionCard({
  href,
  icon,
  title,
  count,
  unit,
  alert,
  alertTone,
  blurb,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  count: number;
  unit: string;
  alert: string | null;
  alertTone: 'danger' | 'muted';
  blurb: string;
}) {
  return (
    <Card interactive className="relative h-full">
      <CardContent className="flex h-full flex-col gap-4 p-6">
        <div className="flex items-start justify-between gap-4">
          <CardIcon
            className={cn(
              count > 0 &&
                alertTone === 'danger' &&
                alert &&
                'bg-[var(--color-danger)]/12 text-[var(--danger-text)] ring-[var(--color-danger)]/20',
            )}
          >
            {icon}
          </CardIcon>
          <span className="flex items-baseline gap-1.5">
            <span className="font-display text-4xl leading-none" data-tabular>
              {count}
            </span>
            <span className="text-sm text-muted-foreground">{unit}</span>
          </span>
        </div>

        <div>
          <h2 className="type-h3">
            {/* Stretched link: the whole card is the target, and the heading
                stays the accessible name of the one link. */}
            <Link href={href} className="after:absolute after:inset-0 after:content-['']">
              {title}
            </Link>
          </h2>
          {alert && (
            <p className="mt-1.5">
              <Badge variant={alertTone === 'danger' ? 'danger' : 'neutral'} dot>
                {alert}
              </Badge>
            </p>
          )}
        </div>

        <p className="text-sm leading-relaxed text-muted-foreground">{blurb}</p>

        <p className="mt-auto flex items-center gap-1.5 text-sm font-medium text-primary">
          Open
          <ArrowRight className="size-4" aria-hidden="true" />
        </p>
      </CardContent>
    </Card>
  );
}

function AdminSkeleton() {
  return (
    <div className="flex flex-col">
      <HeaderSkeleton />
      <div className="flex flex-col gap-10">
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-60 w-full rounded-xl" />
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <StatTileSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
