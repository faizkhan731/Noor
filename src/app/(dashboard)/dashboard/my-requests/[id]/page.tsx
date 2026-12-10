import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { EyeOff, MessageSquare, ShieldAlert, Users } from 'lucide-react';

import {
  ApplicantActions,
  HireApplicant,
} from '@/features/requests/components/application-actions';
import { RequestStatusActions } from '@/features/requests/components/request-status-actions';
import { timeAgo } from '@/features/requests/components/request-card';
import { getApplicants, getMyRequest } from '@/features/requests/queries';
import { requireUser } from '@/lib/auth/guards';
import { formatSalaryRange } from '@/lib/format/money';
import {
  APPLICATION_STATUSES,
  REQUEST_AUDIENCES,
  REQUEST_STATUSES,
  TIMES_OF_DAY,
} from '@/config/site';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge, type BadgeProps } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

import {
  BackLink,
  CardStack,
  EmptyState,
  HeaderSkeleton,
  PanelHeading,
  StackItem,
} from '../../../_components/work-surface';

export const metadata: Metadata = {
  title: 'Request',
  robots: { index: false, follow: false },
};

const AUDIENCE_LABEL = Object.fromEntries(REQUEST_AUDIENCES.map((a) => [a.value, a.label]));
const TIME_LABEL = Object.fromEntries(TIMES_OF_DAY.map((t) => [t.value, t.label]));

export default function MyRequestPage(props: PageProps<'/dashboard/my-requests/[id]'>) {
  return (
    <div className="max-w-4xl">
      <BackLink href="/dashboard/my-requests">My requests</BackLink>

      <Suspense fallback={<DetailSkeleton />}>
        <Detail params={props.params} />
      </Suspense>
    </div>
  );
}

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireUser('/dashboard/my-requests');
  const { id } = await params;

  const request = await getMyRequest(id);
  // RLS scopes `requests` to its owner and staff, so someone else's id returns
  // nothing — a 404, not a 403, which would confirm it exists.
  if (!request) notFound();

  const applicants = await getApplicants(id, ctx.user.id);
  const status = REQUEST_STATUSES[request.status];
  const budget = formatSalaryRange(
    request.budgetMinMinor,
    request.budgetMaxMinor,
    request.budgetCurrency,
    request.budgetPeriod,
  );

  return (
    <>
      <DashboardHeader
        overline={`Request ${request.reference}`}
        title={request.title}
        description={`Posted ${timeAgo(request.createdAt)}`}
      >
        {request.removedAt ? (
          <Badge variant="danger" size="lg" dot>
            Removed from the board
          </Badge>
        ) : (
          <Badge variant={status.tone as BadgeProps['variant']} size="lg" dot>
            {status.label}
          </Badge>
        )}
      </DashboardHeader>

      <div className="flex flex-col gap-10">
        {/* Neutral, and without the reason. The reason is in the audit trail,
            not on this row: it may answer a report the poster must not learn
            about (migration 0046). What the poster needs is what changed for
            them, what did not, and where to go if they disagree. */}
        {request.removedAt && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-[var(--color-danger)]/30 bg-surface-sunken p-5"
          >
            <ShieldAlert
              className="mt-0.5 size-5 shrink-0 text-[var(--danger-text)]"
              aria-hidden="true"
            />
            <div className="flex flex-col gap-1.5 text-base leading-relaxed">
              <p className="font-medium">Our moderation team took this request off the board</p>
              <p className="text-subtle-foreground">
                Teachers can no longer find it or reply to it. Replies you already have are kept
                below, and you can still message those teachers. If you think this was a mistake,{' '}
                <Link
                  href="/contact"
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  contact us
                </Link>{' '}
                and quote {request.reference}.
              </p>
            </div>
          </div>
        )}

        <RequestStatusActions request={request} />

        <Card>
          <CardContent className="p-6 sm:p-7">
            <p className="mb-5 text-base font-semibold text-accent-text">What you asked for</p>
            <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="What you need">{request.serviceNames.join(', ') || '—'}</Field>
              <Field label="Who it is for">
                {AUDIENCE_LABEL[request.audience] ?? request.audience}
              </Field>
              <Field label="How">
                {request.mode === 'online'
                  ? 'Online'
                  : request.mode === 'both'
                    ? 'Online or in person'
                    : 'In person'}
              </Field>
              <Field label="Where">{request.cityName ?? 'Anywhere (online)'}</Field>
              <Field label="When">
                {request.times.length > 0
                  ? request.times.map((t) => TIME_LABEL[t] ?? t).join(', ')
                  : 'Flexible'}
              </Field>
              <Field label="Budget">{budget ?? 'Not stated'}</Field>
            </dl>

            {request.notes && (
              <p className="mt-6 border-t border-border pt-5 text-base leading-relaxed whitespace-pre-line text-subtle-foreground">
                {request.notes}
              </p>
            )}

            {/* Said plainly rather than left as a mystery. The trigger strips
              contact details before storage (migration 0032), so without this
              the seeker would just find their sentence quietly altered. */}
            {request.notesRedacted && (
              <p className="mt-4 flex items-start gap-2 text-base text-muted-foreground">
                <EyeOff className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                We removed contact details from your note. Teachers reach you through Noor, and you
                decide when to share more.
              </p>
            )}
          </CardContent>
        </Card>

        <section aria-labelledby="replies-heading" className="flex flex-col gap-4">
          <PanelHeading id="replies-heading" title="Replies" count={applicants.length} />

          {applicants.length === 0 ? (
            <EmptyState compact icon={<Users />} title="No replies yet">
              {request.removedAt
                ? 'This request is off the board, so teachers cannot see it or reply.'
                : request.status === 'open'
                  ? 'Teachers who match were notified when you posted. Most replies arrive within a couple of days.'
                  : 'This request is not live, so teachers cannot see it. Publish it to start receiving replies.'}
            </EmptyState>
          ) : (
            <CardStack>
              {applicants.map((a, i) => {
                const meta = APPLICATION_STATUSES[a.status];
                const quote = formatSalaryRange(
                  a.quotedAmountMinor,
                  a.quotedAmountMinor,
                  a.quotedCurrency,
                  a.quotedPeriod ?? 'month',
                );

                return (
                  <StackItem key={a.id} index={i}>
                    <Card>
                      <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="font-display text-lg leading-snug">
                              {a.scholarSlug ? (
                                <Link
                                  href={`/scholars/${a.scholarSlug}`}
                                  className="underline-offset-4 hover:underline"
                                >
                                  {a.counterpartyName}
                                </Link>
                              ) : (
                                a.counterpartyName
                              )}
                            </h3>
                            <p className="mt-0.5 text-base text-muted-foreground">
                              Replied {timeAgo(a.createdAt)}
                              {a.quotedAmountMinor !== null && quote ? ` · quoted ${quote}` : ''}
                            </p>
                          </div>
                          <Badge variant={meta.tone as BadgeProps['variant']} dot>
                            {meta.label}
                          </Badge>
                        </div>

                        <blockquote className="border-s-2 border-border-strong ps-4 text-base leading-relaxed whitespace-pre-line text-subtle-foreground">
                          {a.pitch}
                        </blockquote>

                        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
                          <ApplicantActions applicationId={a.id} status={a.status} />
                          {/* Hiring is an enquiry to a listed profile. A declined
                              reply must be reconsidered first, and an unlisted
                              scholar has no profile to enquire through. */}
                          {a.scholarSlug && a.status !== 'declined' && (
                            <HireApplicant
                              scholarSlug={a.scholarSlug}
                              serviceId={a.matchingServiceId ?? null}
                              mode={request.mode}
                              requestTitle={request.title}
                              requestReference={request.reference}
                            />
                          )}
                          {a.conversationId && (
                            <Button asChild variant="ghost" size="md">
                              <Link href={`/dashboard/messages/${a.conversationId}`}>
                                <MessageSquare aria-hidden="true" />
                                Message
                              </Link>
                            </Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  </StackItem>
                );
              })}
            </CardStack>
          )}
        </section>
      </div>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-base text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-base font-medium break-words">{children}</dd>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col">
      <HeaderSkeleton />
      <div className="flex flex-col gap-10">
        <Skeleton className="h-9 w-56 rounded-lg" />
        <Skeleton className="h-52 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    </div>
  );
}
