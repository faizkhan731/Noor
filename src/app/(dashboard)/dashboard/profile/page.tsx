import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ExternalLink, Eye, EyeOff, Lock, Pencil } from 'lucide-react';

import { CompletionMeter } from '@/features/onboarding/components/completion-meter';
import { PublishToggle } from '@/features/onboarding/components/publish-toggle';
import { getMyDraft } from '@/features/onboarding/queries';
import { requireRole } from '@/lib/auth/guards';
import { formatSalaryRange } from '@/lib/format/money';
import { formatPhone } from '@/lib/format/phone';
import {
  SCHOLAR_TITLES,
  TIMES_OF_DAY,
  VERIFICATION_LEVELS,
  type VerificationLevel,
} from '@/config/site';
import { SanadBadge } from '@/shared/islamic/sanad-badge';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardIcon } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

import { HeaderSkeleton, initials } from '../../_components/work-surface';

export const metadata: Metadata = {
  title: 'My profile',
  robots: { index: false, follow: false },
};

const TITLE_LABEL = Object.fromEntries(SCHOLAR_TITLES.map((t) => [t.value, t.label]));
const TIME_LABEL = Object.fromEntries(TIMES_OF_DAY.map((t) => [t.value, t.label]));

/**
 * The scholar's own view of their listing.
 *
 * Deliberately *not* a second rendering of the public profile — that page
 * already exists at `/scholars/[slug]` and this links to it. What a scholar
 * needs here is the half a visitor cannot see: how complete it is, whether it is
 * live, and what is still missing.
 */
export default function MyProfilePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  const ctx = await requireRole('scholar', '/dashboard/profile');
  const draft = await getMyDraft(ctx.user.id);

  const level = draft.verificationLevel as VerificationLevel;
  const salary = formatSalaryRange(
    draft.salaryMin === null ? null : draft.salaryMin * 100,
    draft.salaryMax === null ? null : draft.salaryMax * 100,
    'INR',
    draft.salaryPeriod,
  );

  return (
    <>
      <DashboardHeader
        overline="Teacher profile"
        title="My profile"
        description={draft.headline ?? 'No headline yet.'}
      >
        <Button asChild variant="neutral">
          <Link href="/dashboard/profile/edit">
            <Pencil aria-hidden="true" />
            Edit
          </Link>
        </Button>
        {draft.slug && draft.status === 'listed' && (
          <Button asChild>
            <Link href={`/scholars/${draft.slug}`}>
              View public profile
              <ExternalLink aria-hidden="true" />
            </Link>
          </Button>
        )}
      </DashboardHeader>

      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-12 place-items-center rounded-full bg-primary-subtle font-display text-lg text-primary-subtle-foreground ring-1 ring-primary/15 ring-inset"
          >
            {initials(draft.fullName)}
          </span>
          <h2 className="type-h2">{draft.fullName}</h2>
          <SanadBadge level={level} size="md" />
          <Badge variant={draft.status === 'listed' ? 'success' : 'neutral'}>
            {draft.status === 'listed' ? (
              <>
                <Eye className="size-3" aria-hidden="true" />
                Live
              </>
            ) : (
              <>
                <EyeOff className="size-3" aria-hidden="true" />
                Not listed
              </>
            )}
          </Badge>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <CompletionMeter draft={draft} />
          <PublishToggle
            listed={draft.status === 'listed'}
            completionScore={draft.completionScore}
            slug={draft.slug}
          />
        </div>

        <Card>
          <CardContent className="p-6 sm:p-7">
            <p className="mb-5 text-base font-semibold text-accent-text">What families see</p>
            {/* A real <dl>: `Field` renders dt/dd, and either outside a
                definition list is an axe `dlitem` violation. */}
            <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
              <Field label="Titles">
                {draft.titles.length > 0
                  ? draft.titles.map((t) => TITLE_LABEL[t] ?? t).join(', ')
                  : '—'}
              </Field>
              <Field label="Highest Islamic qualification">
                {draft.highestQualification ?? '—'}
              </Field>
              <Field label="Experience">
                {draft.yearsExperience !== null ? `${draft.yearsExperience} years` : '—'}
              </Field>
              <Field label="Where you studied">
                {draft.institutions.length > 0
                  ? draft.institutions.map((i) => i.institutionName).join(', ')
                  : '—'}
              </Field>
              <Field label="City">{draft.cityName ?? '—'}</Field>
              <Field label="Teaching">
                {[draft.teachesOnline && 'Online', draft.teachesOffline && 'In person']
                  .filter(Boolean)
                  .join(' · ') || '—'}
              </Field>
              <Field label="Available">
                {draft.availableTimes.length > 0
                  ? draft.availableTimes.map((t) => TIME_LABEL[t] ?? t).join(', ')
                  : '—'}
              </Field>
              <Field label="Imamat">{draft.doesImamat ? 'Yes' : 'No'}</Field>
              <Field label="Maslak">{draft.maslak ?? '—'}</Field>
              <Field label="Expected salary">{salary ?? '—'}</Field>
              <Field label="Can relocate">{draft.canRelocate ? 'Yes' : 'No'}</Field>
              <Field label="Certificates">
                {draft.documents.length > 0
                  ? `${draft.documents.length} uploaded`
                  : 'None uploaded yet'}
              </Field>
            </dl>
          </CardContent>
        </Card>

        {/*
          The private block, stated as a promise we can point at.

          These two fields live on `profiles` and are returned by no public
          function (migration 0033). Showing them here, labelled, is how a
          scholar can check for themselves that we hold what they gave us and
          that it is not on the listing.
        */}
        <Card variant="flat" className="bg-surface-sunken">
          <CardContent className="flex flex-col gap-5 p-6 sm:p-7">
            <div className="flex items-start gap-4">
              <CardIcon className="size-10 bg-surface text-muted-foreground ring-border">
                <Lock />
              </CardIcon>
              <div>
                <h2 className="type-h3">Private to Noor</h2>
                <p className="mt-1 text-base leading-relaxed text-muted-foreground">
                  Never on your public profile, never in search results, and never sent to a family.
                  {VERIFICATION_LEVELS[level]
                    ? ` Verification status: ${VERIFICATION_LEVELS[level].label}.`
                    : ''}
                </p>
              </div>
            </div>
            <dl className="grid gap-6 sm:grid-cols-2">
              <Field label="Mobile number">{formatPhone(draft.phone) ?? 'Not given'}</Field>
              <Field label="Current address">{draft.addressLine ?? 'Not given'}</Field>
            </dl>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-base text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-base font-medium break-words">{children}</dd>
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <HeaderSkeleton />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-44 rounded-xl" />
        <Skeleton className="h-44 rounded-xl" />
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  );
}
