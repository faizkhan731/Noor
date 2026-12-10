import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { AlertTriangle, ExternalLink, Landmark } from 'lucide-react';

import { DecisionPanel, DocumentLink } from '@/features/verification/components/decision-panel';
import { getRequestDetail } from '@/features/verification/queries';
import { requireStaff } from '@/lib/auth/guards';
import { SanadBadge } from '@/shared/islamic/sanad-badge';
import { DashboardHeader } from '@/shared/layout/page-header';
import { VERIFICATION_LEVELS, type VerificationLevel } from '@/config/site';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

import { BackLink, HeaderSkeleton } from '../../../../(dashboard)/_components/work-surface';

export const metadata: Metadata = {
  title: 'Review verification',
  robots: { index: false, follow: false },
};

function humanSize(bytes: number | null): string {
  if (!bytes) return '';
  return bytes > 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.round(bytes / 1024)} KB`;
}

export default function ReviewPage(props: PageProps<'/admin/verification/[id]'>) {
  return (
    <>
      <BackLink href="/admin/verification">Queue</BackLink>
      <Suspense
        fallback={
          <div className="flex flex-col">
            <HeaderSkeleton />
            <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
              <Skeleton className="h-[28rem] w-full rounded-xl" />
              <Skeleton className="h-80 w-full rounded-xl" />
            </div>
          </div>
        }
      >
        <Review params={props.params} />
      </Suspense>
    </>
  );
}

/**
 * Adjudication, on one screen.
 *
 * Documents on the left, evidence and decision on the right. Nothing that a
 * reviewer needs lives behind a tab — tab-hopping under queue pressure is
 * exactly when mistakes happen (docs/10 §3).
 */
async function Review({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireStaff(`/admin/verification/${id}`);

  const detail = await getRequestDetail(id);
  if (!detail) notFound();

  const decided = !['pending', 'info_requested'].includes(detail.status);

  return (
    <>
      <DashboardHeader
        overline="Verification review"
        title={detail.fullName}
        description={
          <>
            {detail.headline ?? 'No headline yet'}
            {detail.cityName && ` · ${detail.cityName}`}
          </>
        }
      >
        <div className="flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 shadow-xs">
          <SanadBadge level={detail.currentLevel as VerificationLevel} size="sm" />
          <span className="text-base text-muted-foreground" aria-hidden="true">
            →
          </span>
          <span className="sr-only">requesting</span>
          <Badge size="lg" variant="gold">
            {VERIFICATION_LEVELS[detail.requestedLevel as VerificationLevel].label}
          </Badge>
        </div>
      </DashboardHeader>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        {/* ── Evidence ─────────────────────────────────────────────────── */}
        <div className="flex flex-col gap-6">
          <Card>
            <CardContent className="flex flex-col gap-4 p-6 sm:p-8">
              <h2 className="type-h3">Documents</h2>
              {detail.documents.length === 0 ? (
                <p className="text-base text-muted-foreground">
                  No documents attached — this request cannot be approved.
                </p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {detail.documents.map((doc) => (
                    <DocumentLink
                      key={doc.id}
                      documentId={doc.id}
                      label={doc.kind.replace(/_/g, ' ')}
                      meta={`${doc.fileName ?? 'file'} ${humanSize(doc.sizeBytes)}`}
                    />
                  ))}
                </ul>
              )}
              <p className="text-base leading-relaxed text-muted-foreground">
                Links are signed and expire after 60 seconds. Every open is recorded in the audit
                log.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col gap-5 p-6 sm:p-8">
              <h2 className="type-h3">What they claim</h2>

              <div>
                <p className="text-base text-muted-foreground">Titles</p>
                <ul className="mt-1 flex flex-wrap gap-1.5">
                  {detail.titles.map((t) => (
                    <li key={t}>
                      <Badge size="lg" variant="primary">
                        {t}
                      </Badge>
                    </li>
                  ))}
                  {detail.titles.length === 0 && (
                    <li className="text-base text-muted-foreground">None stated</li>
                  )}
                </ul>
              </div>

              <div>
                <p className="text-base text-muted-foreground">Institutions</p>
                <ul className="mt-2 flex flex-col gap-2">
                  {detail.institutions.map((inst, i) => (
                    <li
                      key={i}
                      className="rounded-xl border border-border bg-surface-sunken p-4 text-base"
                    >
                      <p className="font-medium">{inst.credential ?? 'Studied'}</p>
                      <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
                        {inst.name}
                        {inst.fromYear && (
                          <span>
                            · {inst.fromYear}
                            {inst.toYear ? `–${inst.toYear}` : ''}
                          </span>
                        )}
                        {inst.knownInstitution && (
                          <span className="flex items-center gap-1 text-[var(--success-text)]">
                            <Landmark className="size-3.5" aria-hidden="true" />
                            in registry
                          </span>
                        )}
                      </p>
                    </li>
                  ))}
                  {detail.institutions.length === 0 && (
                    <li className="text-base text-muted-foreground">None listed</li>
                  )}
                </ul>
              </div>

              {detail.slug && (
                <Button asChild variant="neutral" size="sm" className="self-start">
                  <Link href={`/scholars/${detail.slug}`} target="_blank">
                    View their profile
                    <ExternalLink aria-hidden="true" />
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 sm:p-8">
              {decided ? (
                <div className="flex flex-col gap-2">
                  <h2 className="type-h3">Already decided</h2>
                  <p className="text-base text-muted-foreground">
                    This request is{' '}
                    <span className="font-medium text-foreground">{detail.status}</span>. Decisions
                    are recorded in the audit log and cannot be edited.
                  </p>
                </div>
              ) : (
                <DecisionPanel requestId={detail.requestId} scholarName={detail.fullName} />
              )}
            </CardContent>
          </Card>
        </div>

        {/* ── Signals ─────────────────────────────────────── */}
        <div className="flex flex-col gap-6 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardContent className="flex flex-col gap-3 p-6">
              <h2 className="type-h3">Signals</h2>
              <ul className="flex flex-col gap-3 text-base">
                <li className="flex items-center justify-between gap-3 border-b border-border pb-2">
                  <span className="text-muted-foreground">Account age</span>
                  <span className="font-medium" data-tabular>
                    {detail.signals.accountAgeDays} days
                  </span>
                </li>
                <li className="flex items-center justify-between gap-3 border-b border-border pb-2">
                  <span className="text-muted-foreground">Prior requests</span>
                  <span className="font-medium" data-tabular>
                    {detail.signals.priorDecisions}
                  </span>
                </li>
                <li className="flex items-start justify-between gap-3">
                  <span className="text-muted-foreground">Phone reuse</span>
                  {detail.signals.duplicatePhone ? (
                    <span className="flex items-center gap-1 text-end font-medium text-accent-text">
                      <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                      Shared with another account
                    </span>
                  ) : (
                    <span className="font-medium">Unique</span>
                  )}
                </li>
              </ul>
              <p className="text-base leading-relaxed text-muted-foreground">
                Signals are context, not verdicts. A shared phone is common in a household.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
