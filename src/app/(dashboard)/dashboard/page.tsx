import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import {
  ArrowRight,
  Bookmark,
  ClipboardList,
  MessagesSquare,
  PenLine,
  Plus,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react';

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
import { Card, CardContent, CardIcon } from '@/shared/ui/card';
import { Stagger } from '@/shared/motion/stagger';
import { Skeleton } from '@/shared/ui/skeleton';

import {
  HeaderSkeleton,
  PanelHeading,
  StackItem,
  StatTile,
  StatTileSkeleton,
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
  const [draft, mine, counts, board] = await Promise.all([
    getMyDraft(userId),
    getMyVerification(userId),
    getNavCounts(userId, 'scholar'),
    browseRequests({ page: 1 }),
  ]);

  // The name without honorifics ("Hafiz Bilal Ahmed" → "Bilal Ahmed"), not the
  // last word, which is usually a surname.
  const firstName = stripHonorifics(draft.fullName);
  const resumeStep = firstIncompleteStep(draft);
  const level = mine.level as VerificationLevel;
  const panel = buildVerificationPanel(mine);

  return (
    <>
      <DashboardHeader
        overline="Teacher dashboard"
        title={`Assalamu alaikum${firstName ? `, ${firstName}` : ''}`}
        description="Your profile, your replies and the work available today."
      >
        <Button asChild>
          <Link href="/dashboard/opportunities">
            Find work
            <ArrowRight data-icon="trailing" aria-hidden="true" />
          </Link>
        </Button>
      </DashboardHeader>

      <div className="flex flex-col gap-10">
        <Stagger className="grid gap-4 sm:grid-cols-3" itemClassName="h-full">
          <StatTile
            icon={<Send />}
            value={counts.openApplications ?? 0}
            label="Live applications"
            sub="Replies still waiting on a family"
            href="/dashboard/applications"
          />
          <StatTile
            icon={<MessagesSquare />}
            value={counts.unreadMessages ?? 0}
            label="Unread messages"
            sub="Across enquiries and requests"
            href="/dashboard/messages"
          />
          <StatTile
            icon={<ClipboardList />}
            value={board.total}
            label="Open requests"
            sub="On the board right now"
            href="/dashboard/opportunities"
            tone="gold"
          />
        </Stagger>

        <section aria-labelledby="listing-heading" className="flex flex-col gap-4">
          <PanelHeading id="listing-heading" title="Your listing" />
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
              <div className="flex min-w-0 flex-1 items-start gap-4">
                <span
                  className={cn(
                    'grid size-11 shrink-0 place-items-center rounded-xl',
                    PANEL_TONE[panel.tone],
                  )}
                >
                  <ShieldCheck className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="type-overline">Sanad verification</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg leading-snug">{panel.headline}</h3>
                    <SanadBadge level={level} size="sm" />
                  </div>
                  <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-muted-foreground">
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

          {draft.completionScore < 100 && (
            <Card variant="tint">
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
                <div className="flex min-w-0 items-start gap-4">
                  <CardIcon className="size-11">
                    <PenLine />
                  </CardIcon>
                  <div>
                    <h3 className="type-h3">
                      {draft.completionScore >= 60
                        ? 'Keep refining your profile'
                        : 'Finish your profile'}
                    </h3>
                    <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted-foreground">
                      Everything saves as you go, so you can stop and come back on any device.
                    </p>
                  </div>
                </div>
                <Button asChild>
                  <Link href={`/onboarding/scholar/${resumeStep}`}>
                    {draft.completionScore === 0 ? 'Start' : 'Continue'}
                    <ArrowRight data-icon="trailing" aria-hidden="true" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          )}
        </section>

        {board.items.length > 0 && (
          <section aria-labelledby="latest-heading" className="flex flex-col gap-4">
            <PanelHeading
              id="latest-heading"
              title="Latest requests"
              description="Families and masjids who posted most recently."
              action={
                <Button asChild variant="ghost" size="sm">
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
  const counts = await getNavCounts(userId, 'seeker');

  return (
    <>
      <DashboardHeader
        overline="Your account"
        title="Assalamu alaikum"
        description="Find a teacher, or post what you need and let them come to you."
      >
        <Button asChild>
          <Link href="/dashboard/my-requests/new">
            <Plus aria-hidden="true" />
            Post a request
          </Link>
        </Button>
      </DashboardHeader>

      <div className="flex flex-col gap-10">
        <Stagger className="grid gap-4 sm:grid-cols-3" itemClassName="h-full">
          <StatTile
            icon={<ClipboardList />}
            value={counts.openRequests ?? 0}
            label="Open requests"
            sub="Live on the board for teachers"
            href="/dashboard/my-requests"
          />
          <StatTile
            icon={<MessagesSquare />}
            value={counts.unreadMessages ?? 0}
            label="Unread messages"
            sub="From teachers you are talking to"
            href="/dashboard/messages"
          />
          <StatTile
            icon={<Bookmark />}
            value={0}
            label="Saved profiles"
            sub="Teachers you kept for later"
            href="/dashboard/saved"
            tone="gold"
            /* Deliberately not counted: it would be a fourth query on the
               hottest page for a number nobody acts on. The link still works. */
            hideValue
          />
        </Stagger>

        <section aria-labelledby="next-heading" className="flex flex-col gap-4">
          <PanelHeading id="next-heading" title="Two ways to find a teacher" />
          <div className="grid gap-5 sm:grid-cols-2">
            <Card interactive="subtle" className="h-full">
              <CardContent className="flex h-full flex-col gap-4 p-6">
                <CardIcon>
                  <Search />
                </CardIcon>
                <div className="flex flex-col gap-2">
                  <h3 className="type-h3">Search the directory</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Filter by city, language, maslak, experience and whether they teach online. Save
                    the ones you like and compare later.
                  </p>
                </div>
                <Button asChild variant="outline" className="mt-auto self-start">
                  <Link href="/scholars">
                    Find a teacher
                    <ArrowRight data-icon="trailing" aria-hidden="true" />
                  </Link>
                </Button>
              </CardContent>
            </Card>

            <Card interactive="subtle" className="h-full">
              <CardContent className="flex h-full flex-col gap-4 p-6">
                <CardIcon className="bg-[var(--accent-subtle)] text-[var(--accent-on-subtle)] ring-[var(--color-gold-500)]/25">
                  <ClipboardList />
                </CardIcon>
                <div className="flex flex-col gap-2">
                  <h3 className="type-h3">Or let them find you</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Post what you need once. Matching teachers are notified and reply through Noor —
                    they never see your number, email or address.
                  </p>
                </div>
                <Button asChild className="mt-auto self-start">
                  <Link href="/dashboard/my-requests/new">Post a request</Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </section>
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
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-44 rounded-xl" />
        </div>
        <Skeleton className="h-32 rounded-xl" />
      </div>
    </div>
  );
}
