import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { AvailabilityStep } from '@/features/onboarding/components/steps/availability-step';
import { BioStep } from '@/features/onboarding/components/steps/bio-step';
import { CredentialsStep } from '@/features/onboarding/components/steps/credentials-step';
import { DocumentsStep } from '@/features/onboarding/components/steps/documents-step';
import { ExpertiseStep } from '@/features/onboarding/components/steps/expertise-step';
import { IdentityStep } from '@/features/onboarding/components/steps/identity-step';
import { LocationStep } from '@/features/onboarding/components/steps/location-step';
import { ServicesStep } from '@/features/onboarding/components/steps/services-step';
import { StepProgress, StepRail } from '@/features/onboarding/components/step-frame';
import { WizardHeader } from '@/features/onboarding/components/wizard-header';
import { CompletionMeter } from '@/features/onboarding/components/completion-meter';
import { getMyDraft, stepCompletion } from '@/features/onboarding/queries';
import { isStepSlug, STEP_SLUGS, type StepSlug } from '@/features/onboarding/steps';
import { getAllCities, getCatalogue } from '@/features/search/queries';
import { requireRole } from '@/lib/auth/guards';
import { Container } from '@/shared/layout/container';
import { Skeleton } from '@/shared/ui/skeleton';

export const metadata: Metadata = {
  title: 'Build your profile',
  robots: { index: false, follow: false },
};

export function generateStaticParams() {
  return STEP_SLUGS.map((step) => ({ step }));
}

export default async function WizardStepPage(props: PageProps<'/onboarding/scholar/[step]'>) {
  const { step } = await props.params;
  if (!isStepSlug(step)) notFound();

  return (
    <div className="min-h-dvh bg-background">
      <WizardHeader />

      {/* A real <main>, with the id the root layout's skip link targets.
          Without it axe reports `landmark-one-main` plus a `region` violation for
          every block on the page — eight of them here — because none of the
          content sits inside a landmark. That also means a screen-reader user
          navigating by region cannot reach the wizard at all, and the "Skip to
          content" link at the top of every page pointed at nothing. The
          onboarding flow had never been audited; the public routes had been at
          zero for months. */}
      <main id="main" className="bg-background">
        <Container className="py-8 sm:py-12">
          <Suspense fallback={<WizardSkeleton />}>
            <WizardBody step={step} />
          </Suspense>
        </Container>
      </main>
    </div>
  );
}

async function WizardBody({ step }: { step: StepSlug }) {
  const ctx = await requireRole('scholar', `/onboarding/scholar/${step}`);
  const draft = await getMyDraft(ctx.user.id);
  const completed = stepCompletion(draft);

  return (
    <div className="grid gap-6 lg:grid-cols-[17rem_1fr] lg:gap-10">
      <aside className="hidden lg:block">
        <div className="sticky top-24 flex flex-col gap-5">
          <div className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
            <p className="px-2 pt-1 pb-3 type-overline">Your profile</p>
            <StepRail current={step} completed={completed} />
          </div>
          <CompletionMeter draft={draft} showAction={false} />
        </div>
      </aside>

      <div className="lg:hidden">
        <StepProgress current={step} completed={completed} />
      </div>

      <div className="min-w-0 rounded-2xl border border-border bg-surface p-6 shadow-md sm:p-10">
        <StepBody step={step} draft={draft} userId={ctx.user.id} />
      </div>
    </div>
  );
}

async function StepBody({
  step,
  draft,
  userId,
}: {
  step: StepSlug;
  draft: Awaited<ReturnType<typeof getMyDraft>>;
  userId: string;
}) {
  switch (step) {
    case 'identity':
      return <IdentityStep userId={userId} draft={draft} />;

    case 'credentials':
      return <CredentialsStep draft={draft} />;

    case 'expertise': {
      const catalogue = await getCatalogue();
      return <ExpertiseStep draft={draft} languages={catalogue.languages} />;
    }

    case 'services': {
      const catalogue = await getCatalogue();
      const isVerified =
        draft.verificationLevel === 'document_verified' ||
        draft.verificationLevel === 'institution_endorsed';
      return <ServicesStep draft={draft} catalogue={catalogue.services} isVerified={isVerified} />;
    }

    case 'location': {
      const cities = await getAllCities(500);
      return (
        <LocationStep
          draft={draft}
          cities={cities.map((c) => ({ id: c.id, name: c.name, stateName: c.stateName }))}
        />
      );
    }

    case 'availability':
      return <AvailabilityStep draft={draft} />;

    case 'documents':
      return <DocumentsStep userId={userId} draft={draft} />;

    case 'bio':
      return <BioStep draft={draft} />;
  }
}

function WizardSkeleton() {
  // Mirrors the resolved layout: the rail card and meter beside the step card
  // on desktop, the compact progress above it on a phone.
  return (
    <div className="grid gap-6 lg:grid-cols-[17rem_1fr] lg:gap-10" aria-hidden="true">
      <aside className="hidden flex-col gap-5 lg:flex">
        <div className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-4">
          <Skeleton className="mx-2 mb-2 h-3 w-24" />
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
        <Skeleton className="h-36 w-full rounded-xl" />
      </aside>
      <Skeleton className="h-20 w-full rounded-xl lg:hidden" />
      <div className="flex flex-col gap-6 rounded-2xl border border-border bg-surface p-6 sm:p-10">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-4 w-72 max-w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    </div>
  );
}
