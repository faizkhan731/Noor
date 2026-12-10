import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';

import { BookingStatusBadge } from '@/features/booking/components/booking-card';
import { getBookingsFor } from '@/features/booking/queries';
import { getInbox } from '@/features/messaging/queries';
import { getMyApplications, getMyRequests } from '@/features/requests/queries';
import { CompletionMeter } from '@/features/onboarding/components/completion-meter';
import { PublishToggle } from '@/features/onboarding/components/publish-toggle';
import { firstIncompleteStep, getMyDraft } from '@/features/onboarding/queries';
import { browseRequests } from '@/features/requests/queries';
import { RequestCard } from '@/features/requests/components/request-card';
import { VerificationActions } from '@/features/verification/components/verification-actions';
import { buildVerificationPanel, type VerificationPanelView } from '@/features/verification/panel';
import { getMyVerification } from '@/features/verification/queries';
import { requireUser } from '@/lib/auth/guards';
import { stripHonorifics } from '@/lib/format/name';
import { cn } from '@/lib/utils/cn';
import { type VerificationLevel } from '@/config/site';
import { SanadBadge } from '@/shared/islamic/sanad-badge';
import { DashboardHeader } from '@/shared/layout/page-header';
import { getNavCounts } from '@/shared/layout/dashboard-counts';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

import {
  HeaderSkeleton,
  NeedsYou,
  Numeral,
  PanelHeading,
  StackItem,
  StatTileSkeleton,
  initials,
} from '../_components/work-surface';

export const metadata: Metadata = {
  title: 'Dashboard',
  robots: { index: false, follow: false },
};

/** Tone of the verification card's icon. The text tokens are the AA-held pair. */
const PANEL_TONE: Record<VerificationPanelView['tone'], string> = {
  neutral: 'bg-surface-sunken text-muted-foreground',
  info: 'bg-primary-subtle text-primary',
  success: 'bg-[var(--color-success)]/12 text-[var(--success-text)]',
  danger: 'bg-[var(--color-danger)]/12 text-[var(--danger-text)]',
};

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  const ctx = await requireUser('/dashboard');

  if (ctx.role === 'seeker') return <SeekerHome userId={ctx.user.id} />;
  return <ScholarHome userId={ctx.user.id} />;
}

/* ─── Scholar ─────────────────────────────────────────────────────────────── */

async function ScholarHome({ userId }: { userId: string }) {
  // Four independent reads, one round trip. The board query is what makes this
  // page worth opening daily rather than once at sign-up.
  const [draft, mine, counts, board, bookings, inbox, applications] = await Promise.all([
    getMyDraft(userId),
    getMyVerification(userId),
    getNavCounts(userId, 'scholar'),
    browseRequests({ page: 1 }),
    getBookingsFor(userId, 'scholar'),
    getInbox(userId),
    getMyApplications(userId),
  ]);

  // Only what is genuinely waiting on this teacher, from rows already read.
  const pending = bookings.filter((b) => b.status === 'pending');
  const unreadThreads = inbox.filter((c) => c.unread);
  const shortlisted = applications.filter((a) => a.status === 'shortlisted');
  const needs = [
    ...pending.slice(0, 3).map((b) => ({
      key: `b-${b.id}`,
      title: `${b.counterpartyName} sent an enquiry`,
      detail: b.message ? `\u201c${b.message}\u201d` : b.serviceName,
      action: (
        <Button asChild>
          <Link href={`/dashboard/requests/${b.id}`}>Read and reply</Link>
        </Button>
      ),
    })),
    ...unreadThreads.slice(0, 3).map((c) => ({
      key: `c-${c.id}`,
      title: `${c.counterpartyName} wrote to you`,
      detail: c.lastMessage ? `\u201c${c.lastMessage}\u201d` : c.subject,
      action: (
        <Button asChild variant="neutral">
          <Link href={`/dashboard/messages/${c.id}`}>Open message</Link>
        </Button>
      ),
    })),
    ...shortlisted.slice(0, 2).map((a) => ({
      key: `a-${a.id}`,
      title: `${a.counterpartyName} shortlisted you`,
      detail: a.requestTitle,
      action: (
        <Button asChild variant="neutral">
          <Link
            href={
              a.conversationId
                ? `/dashboard/messages/${a.conversationId}`
                : '/dashboard/applications'
            }
          >
            View
          </Link>
        </Button>
      ),
    })),
    ...(draft.completionScore < 100
      ? [
          {
            key: 'profile',
            title:
              draft.completionScore >= 60 ? 'Keep refining your profile' : 'Finish your profile',
            detail: `${draft.completionScore}% complete. Everything saves as you go.`,
            action: (
              <Button asChild variant="neutral">
                <Link href={`/onboarding/scholar/${firstIncompleteStep(draft)}`}>
                  {draft.completionScore === 0 ? 'Start' : 'Continue'}
                </Link>
              </Button>
            ),
          },
        ]
      : []),
  ];

  // The name without honorifics ("Hafiz Bilal Ahmed" → "Bilal Ahmed"), not the
  // last word, which is usually a surname.
  const firstName = stripHonorifics(draft.fullName);
  const level = mine.level as VerificationLevel;
  const panel = buildVerificationPanel(mine);

  return (
    <>
      <DashboardHeader
        title={`Assalamu alaikum${firstName ? `, ${firstName}` : ''}`}
        description="Here is what is waiting for you today."
      >
        <Button asChild>
          <Link href="/dashboard/opportunities">
            Find work
            <ArrowRight data-icon="trailing" aria-hidden="true" />
          </Link>
        </Button>
      </DashboardHeader>

      <div className="flex flex-col gap-10">
        <NeedsYou
          items={needs}
          allClear="Nothing is waiting on you. New enquiries and messages will appear here."
        />

        <Card variant="flat" className="shadow-xs">
          <CardContent className="grid gap-6 p-6 sm:grid-cols-3">
            <Numeral value={pending.length} label="Enquiries to answer" />
            <Numeral value={counts.unreadMessages ?? 0} label="Unread messages" />
            <Numeral value={board.total} label="Open requests on the board" />
          </CardContent>
        </Card>

        <section aria-labelledby="listing-heading" className="flex flex-col gap-4">
          <PanelHeading id="listing-heading" title="Your public profile" />
          <div className="grid gap-5 lg:grid-cols-2">
            <CompletionMeter draft={draft} />
            <PublishToggle
              listed={draft.status === 'listed'}
              completionScore={draft.completionScore}
              slug={draft.slug}
            />
          </div>

          {/* Verification status, stated as what has actually happened. */}
          <Card>
            <CardContent className="flex flex-wrap items-start justify-between gap-5 p-6">
              <div className="flex min-w-0 flex-1 basis-72 items-start gap-4">
                <span
                  className={cn(
                    'grid size-11 shrink-0 place-items-center rounded-xl',
                    PANEL_TONE[panel.tone],
                  )}
                >
                  <ShieldCheck className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-semibold text-accent-text">Sanad verification</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-xl leading-snug">{panel.headline}</h3>
                    <SanadBadge level={level} size="sm" />
                  </div>
                  <p className="mt-1.5 max-w-prose text-base leading-relaxed text-muted-foreground">
                    {panel.detail}
                  </p>
                </div>
              </div>
              <VerificationActions
                canSubmit={panel.canSubmit}
                canWithdraw={panel.canWithdraw}
                requestId={mine.requestId}
                hasDocuments={mine.documentCount > 0}
              />
            </CardContent>
          </Card>
        </section>

        {board.items.length > 0 && (
          <section aria-labelledby="latest-heading" className="flex flex-col gap-4">
            <PanelHeading
              id="latest-heading"
              title="Latest requests"
              description="Families and masjids who posted most recently."
              action={
                <Button asChild variant="neutral" size="sm">
                  <Link href="/dashboard/opportunities">
                    See all
                    <ArrowRight data-icon="trailing" aria-hidden="true" />
                  </Link>
                </Button>
              }
            />
            <ul className="grid gap-5 xl:grid-cols-2">
              {board.items.slice(0, 4).map((r, i) => (
                <StackItem key={r.id} index={i} className="h-full">
                  <RequestCard request={r} href={`/dashboard/opportunities/${r.id}`} />
                </StackItem>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}

/* ─── Seeker ──────────────────────────────────────────────────────────────── */

async function SeekerHome({ userId }: { userId: string }) {
  const [counts, bookings, inbox, requests] = await Promise.all([
    getNavCounts(userId, 'seeker'),
    getBookingsFor(userId, 'seeker'),
    getInbox(userId),
    getMyRequests(userId),
  ]);

  // Only what is genuinely waiting on this person, from rows already read.
  const unreadThreads = inbox.filter((c) => c.unread);
  const withApplicants = requests.filter((r) => r.status === 'open' && r.applicationCount > 0);
  const needs = [
    ...unreadThreads.slice(0, 3).map((c) => ({
      key: `c-${c.id}`,
      title: `${c.counterpartyName} replied`,
      detail: c.lastMessage ? `\u201c${c.lastMessage}\u201d` : c.subject,
      action: (
        <Button asChild>
          <Link href={`/dashboard/messages/${c.id}`}>Reply</Link>
        </Button>
      ),
    })),
    ...withApplicants.slice(0, 3).map((r) => ({
      key: `r-${r.id}`,
      title: `${r.applicationCount} ${r.applicationCount === 1 ? 'teacher has' : 'teachers have'} applied`,
      detail: r.title,
      action: (
        <Button asChild variant="neutral">
          <Link href={`/dashboard/my-requests/${r.id}`}>See who applied</Link>
        </Button>
      ),
    })),
  ];
  const recent = bookings.slice(0, 4);
  const inProgress = bookings.filter((b) =>
    ['accepted', 'confirmed', 'in_progress'].includes(b.status),
  ).length;

  return (
    <>
      <DashboardHeader
        title="Assalamu alaikum"
        description="Find a teacher, or post what you need and let teachers come to you."
      >
        <Button asChild>
          <Link href="/scholars">Find a teacher</Link>
        </Button>
      </DashboardHeader>

      <div className="flex flex-col gap-10">
        <NeedsYou
          items={needs}
          allClear="Nothing is waiting on you. When a teacher replies, it will appear here."
        />

        <section aria-labelledby="enq-heading">
          <Card variant="flat" className="overflow-hidden shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-6 pb-4">
              <h2 id="enq-heading" className="type-h2">
                Your enquiries
              </h2>
              {bookings.length > 0 && (
                <Link
                  href="/dashboard/requests"
                  className="inline-flex min-h-12 items-center font-semibold text-primary underline-offset-4 hover:underline"
                >
                  See all
                </Link>
              )}
            </div>
            {recent.length === 0 ? (
              <p className="border-t border-border px-6 py-8 text-lg text-subtle-foreground">
                You have not sent an enquiry yet. Find a teacher whose experience fits, and send
                them a message.
              </p>
            ) : (
              <ul className="divide-y divide-border border-t border-border">
                {recent.map((b) => (
                  <li
                    key={b.id}
                    className="relative flex flex-wrap items-center gap-x-5 gap-y-3 px-6 py-5 hover:bg-surface-sunken/70"
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-12 shrink-0 place-items-center rounded-full bg-primary-subtle font-display text-base text-primary-subtle-foreground"
                    >
                      {initials(b.counterpartyName)}
                    </span>
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="font-semibold">
                        <Link
                          href={`/dashboard/requests/${b.id}`}
                          className="after:absolute after:inset-0 after:content-['']"
                        >
                          {b.counterpartyName}
                        </Link>
                      </p>
                      <p className="truncate text-base text-muted-foreground">{b.serviceName}</p>
                    </div>
                    <BookingStatusBadge status={b.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>

        <Card variant="flat" className="shadow-xs">
          <CardContent className="grid gap-6 p-6 sm:grid-cols-3">
            <Numeral value={inProgress} label="Enquiries in progress" />
            <Numeral value={counts.unreadMessages ?? 0} label="Unread messages" />
            <Numeral value={counts.openRequests ?? 0} label="Open requests" />
          </CardContent>
        </Card>

        <Card variant="flat" className="shadow-xs">
          <CardContent className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 p-6">
            <div className="min-w-0 flex-1 basis-72">
              <h2 className="type-h3">Not sure who to ask?</h2>
              <p className="text-lg text-subtle-foreground">
                Post what you need once. Matching teachers reply through Noor, and never see your
                number, email or address.
              </p>
            </div>
            <Button asChild variant="neutral">
              <Link href="/dashboard/my-requests/new">Post a request</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

/* ─── Shared ──────────────────────────────────────────────────────────────── */

function DashboardSkeleton() {
  return (
    <div className="flex flex-col">
      <HeaderSkeleton />
      <div className="flex flex-col gap-10">
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <StatTileSkeleton key={i} />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <Skeleton className="h-52 rounded-xl" />
          <Skeleton className="h-52 rounded-xl" />
        </div>
        <Skeleton className="h-40 rounded-xl" />
      </div>
    </div>
  );
}
