import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { Check, Clock, MapPin, Users, Video, Wallet } from 'lucide-react';

import { ReportControl } from '@/features/moderation/components/report-control';
import { ApplyForm } from '@/features/requests/components/apply-form';
import { timeAgo } from '@/features/requests/components/request-card';
import { getRequestCard } from '@/features/requests/queries';
import { requireRole } from '@/lib/auth/guards';
import { createClient } from '@/lib/supabase/server';
import { formatSalaryRange } from '@/lib/format/money';
import { REQUEST_AUDIENCES, TIMES_OF_DAY } from '@/config/site';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

import { BackLink, HeaderSkeleton, PanelHeading } from '../../../_components/work-surface';

export const metadata: Metadata = {
  title: 'Request',
  robots: { index: false, follow: false },
};

const AUDIENCE_LABEL = Object.fromEntries(REQUEST_AUDIENCES.map((a) => [a.value, a.label]));
const TIME_LABEL = Object.fromEntries(TIMES_OF_DAY.map((t) => [t.value, t.label]));

export default function OpportunityPage(props: PageProps<'/dashboard/opportunities/[id]'>) {
  return (
    <div className="max-w-4xl">
      <BackLink href="/dashboard/opportunities">All requests</BackLink>

      <Suspense fallback={<DetailSkeleton />}>
        <Detail params={props.params} />
      </Suspense>
    </div>
  );
}

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireRole('scholar', '/dashboard/opportunities');
  const { id } = await params;

  const request = await getRequestCard(id);
  // `request_detail()` returns nothing for a request that is closed, expired,
  // taken down by moderation (0046) or never existed — all four are a 404 from
  // here, and deliberately indistinguishable. "That request was filled" would confirm to a stranger
  // that a given id is real.
  if (!request) notFound();

  // The safeguarding gate, checked here for the message and enforced by a
  // trigger regardless (PRD TS-2, migration 0032).
  const supabase = await createClient();
  const { data: me } = await supabase
    .from('scholars')
    .select('verification_level')
    .eq('id', ctx.user.id)
    .maybeSingle();

  const verified =
    me?.verification_level === 'document_verified' ||
    me?.verification_level === 'institution_endorsed';

  const blocked =
    request.audience === 'children' && !verified
      ? 'This family is asking for a teacher for their children, so replies are limited to Sanad-verified teachers. Send us your certificates and we will review them by hand, usually within 48 hours.'
      : undefined;

  const budget = formatSalaryRange(
    request.budgetMinMinor,
    request.budgetMaxMinor,
    request.budgetCurrency,
    request.budgetPeriod,
  );
  const place = [request.cityName, request.stateName].filter(Boolean).join(', ');

  const replies =
    request.applicationCount === 0
      ? 'No replies yet'
      : `${request.applicationCount} ${request.applicationCount === 1 ? 'reply' : 'replies'}`;

  return (
    <article>
      <DashboardHeader
        overline={`Request ${request.reference}`}
        title={request.title}
        description={`Posted ${timeAgo(request.createdAt)} · ${replies}`}
      />

      <div className="flex flex-col gap-10">
        <Card>
          <CardContent className="flex flex-col gap-6 p-6 sm:p-7">
            {request.serviceNames.length > 0 && (
              <ul className="flex flex-wrap gap-1.5">
                {request.serviceNames.map((name) => (
                  <li key={name}>
                    <Badge variant="primary">{name}</Badge>
                  </li>
                ))}
              </ul>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <Fact icon={<Users className="size-4" aria-hidden="true" />} label="Who it is for">
                {AUDIENCE_LABEL[request.audience] ?? request.audience}
                {request.learnerCount
                  ? ` · ${request.learnerCount} student${request.learnerCount > 1 ? 's' : ''}`
                  : ''}
                {request.learnerGender && request.learnerGender !== 'both'
                  ? ` · ${request.learnerGender === 'male' ? 'boys / men' : 'girls / women'}`
                  : ''}
              </Fact>

              <Fact
                icon={
                  request.mode === 'online' ? (
                    <Video className="size-4" aria-hidden="true" />
                  ) : (
                    <MapPin className="size-4" aria-hidden="true" />
                  )
                }
                label="Where"
              >
                {request.mode === 'online'
                  ? 'Online'
                  : request.mode === 'both'
                    ? `${place || 'In person'} · or online`
                    : place || 'In person'}
              </Fact>

              <Fact icon={<Clock className="size-4" aria-hidden="true" />} label="When">
                {request.times.length > 0
                  ? request.times.map((t) => TIME_LABEL[t] ?? t).join(', ')
                  : 'Flexible'}
              </Fact>

              <Fact icon={<Wallet className="size-4" aria-hidden="true" />} label="Budget">
                {budget ?? 'Not stated'}
              </Fact>
            </div>

            {request.notes && (
              <div className="flex flex-col gap-2 border-t border-border pt-5">
                <h2 className="text-base font-semibold text-accent-text">In their words</h2>
                <p className="leading-relaxed whitespace-pre-line text-subtle-foreground">
                  {request.notes}
                </p>
              </div>
            )}

            {/* PRD TS-5: everything someone else wrote has a report affordance.
                A request is the widest-broadcast user text on the platform —
                every matching teacher sees it — and it was the one thing that
                could not be reported. Outside the facts above, at the foot of
                the card, so it is findable without competing with "Reply". */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <p className="text-base text-muted-foreground">
                Something wrong with this request? Our moderators will look at it.
              </p>
              <ReportControl
                subjectType="request"
                subjectId={request.id}
                subjectLabel="this request"
                returnTo={`/dashboard/opportunities/${request.id}`}
              />
            </div>
          </CardContent>
        </Card>

        <section aria-labelledby="reply-heading" className="flex flex-col gap-4">
          <PanelHeading
            id="reply-heading"
            title={request.hasApplied ? 'You have replied' : 'Reply to this'}
          />

          {request.hasApplied ? (
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[var(--color-success)]/30 bg-[var(--color-success)]/10 p-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--color-success)]/15">
                <Check className="size-5 text-[var(--success-text)]" aria-hidden="true" />
              </span>
              <p className="flex-1 text-base">
                Your reply is with them. You will be notified if they shortlist you.
              </p>
              <Button asChild variant="neutral" size="md">
                <Link href="/dashboard/applications">My applications</Link>
              </Button>
            </div>
          ) : (
            <Card>
              <CardContent className="p-6 sm:p-7">
                <ApplyForm requestId={request.id} blocked={blocked} />
              </CardContent>
            </Card>
          )}
        </section>
      </div>
    </article>
  );
}

/** A `sr-only` label rather than `aria-label` on a div — see AGENTS.md. */
function Fact({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-subtle text-primary-subtle-foreground">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-base text-muted-foreground">{label}</p>
        <p className="mt-0.5 text-base font-medium">{children}</p>
      </div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col">
      <HeaderSkeleton />
      <div className="flex flex-col gap-10">
        <Skeleton className="h-60 w-full rounded-xl" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
    </div>
  );
}
