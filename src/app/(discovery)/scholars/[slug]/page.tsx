import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowLeft, ArrowRight, FileText, Lock, MessageSquare, Star } from 'lucide-react';

import { EnquiryForm } from '@/features/booking/components/enquiry-form';
import { ReportControl } from '@/features/moderation/components/report-control';
import { MonogramAvatar } from '@/features/scholars/components/monogram-avatar';
import { ProfileSave, ProfileSaveFallback } from '@/features/scholars/components/profile-save';
import {
  AboutSection,
  AtAGlance,
  AvailabilitySection,
  CredentialsSection,
  ReviewsSection,
  SchoolOfThought,
  ServicesSection,
  TitleArabic,
  TitlePills,
  VerificationLedger,
} from '@/features/scholars/components/profile-sections';
import { VerifiedLine } from '@/features/scholars/components/verified-line';
import { ScholarCard } from '@/features/scholars/components/scholar-card';
import {
  getScholarBySlug,
  getScholarReviews,
  getScholarSlugs,
  getSimilarScholars,
  type ScholarProfile,
} from '@/features/scholars/profile-queries';
import { siteConfig } from '@/config/site';
import { formatFromRate } from '@/lib/format/money';
import { stripHonorifics } from '@/lib/format/name';
import { breadcrumbLd, jsonLdScript } from '@/lib/seo/json-ld';
import { NotFoundState } from '@/shared/feedback/not-found-state';
import { Container } from '@/shared/layout/container';
import { Section } from '@/shared/layout/section';
import { Stagger } from '@/shared/motion/stagger';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';

/**
 * The most-visible profiles are prebuilt; the rest render on first request.
 *
 * Cache Components requires at least one entry — an empty array throws
 * EmptyGenerateStaticParamsError and 500s the whole route. That is exactly the
 * state of a fresh deployment before any scholar has published, so the empty
 * case returns a sentinel that resolves to notFound() rather than breaking
 * every profile URL on day one.
 */
export async function generateStaticParams() {
  const slugs = await getScholarSlugs(200);
  return slugs.length > 0 ? slugs.map((slug) => ({ slug })) : [{ slug: '__none__' }];
}

export async function generateMetadata(props: PageProps<'/scholars/[slug]'>): Promise<Metadata> {
  const { slug } = await props.params;
  const scholar = await getScholarBySlug(slug);
  // `noindex` matters as much as the title: this route answers 200 for an unknown
  // slug (see `shared/feedback/not-found-state.tsx`), so the meta tag is the only
  // thing keeping a dead profile URL out of the index.
  if (!scholar) return { title: 'Scholar not found', robots: { index: false, follow: true } };

  const location = [scholar.cityName, scholar.stateName].filter(Boolean).join(', ');
  const title = `${scholar.fullName}${location ? ` — ${location}` : ''}`;

  return {
    title,
    description:
      scholar.headline ??
      `${scholar.fullName} on Noor${location ? `, ${location}` : ''}. Credentials reviewed by hand.`,
    alternates: { canonical: `/scholars/${scholar.slug}` },
    openGraph: {
      type: 'profile',
      title,
      description: scholar.headline ?? undefined,
      url: `${siteConfig.url}/scholars/${scholar.slug}`,
    },
  };
}

/** Display strings for `public.marital_status_t`. */
const MARITAL_STATUS_LABEL: Record<NonNullable<ScholarProfile['maritalStatus']>, string> = {
  single: 'Single',
  married: 'Married',
  divorced: 'Divorced',
  widowed: 'Widowed',
};

export default async function ScholarProfilePage(props: PageProps<'/scholars/[slug]'>) {
  const { slug } = await props.params;
  const scholar = await getScholarBySlug(slug);

  /* Rendered rather than thrown: `notFound()` answers a bare-text 500 on this
     route. The measurement and the bisection are in the component. */
  if (!scholar) {
    return (
      <NotFoundState
        title="This profile is not available"
        description="The link may be out of date, or the scholar may have unlisted themselves. A scholar can remove their listing at any time, and we honour that immediately."
      />
    );
  }

  const [reviews, similar] = await Promise.all([
    getScholarReviews(scholar.id),
    getSimilarScholars(scholar),
  ]);

  const location = [scholar.cityName, scholar.stateName].filter(Boolean).join(', ');
  const profilePath = `/scholars/${scholar.slug}`;
  // The name the card speaks in: the personal name without the honorific —
  // "Nasreen Fatima", not "Ustadha Nasreen Fatima". It used to be the *last*
  // word ("Enquire with Fatima", "until Ahmed accepts"), which for most names
  // here is a surname or a father's name, and for "Maulana Abdul Qadir" would
  // not be a short name at all. Dropping only the honorific never guesses which
  // part of a name a person goes by.
  const shortName = stripHonorifics(scholar.fullName);
  const fromRate = formatFromRate(
    scholar.salaryMinMinor,
    scholar.salaryCurrency,
    scholar.salaryPeriod,
  );

  /**
   * Person + AggregateRating.
   *
   * The rating block is emitted only above a review-count floor: a single
   * five-star review rendered as "5.0 ★" in a search result is technically true
   * and materially misleading, and Google treats it as a rich-result violation.
   */
  const personLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: scholar.fullName,
    url: `${siteConfig.url}/scholars/${scholar.slug}`,
    description: scholar.headline ?? undefined,
    jobTitle: scholar.titles.join(', ') || undefined,
    knowsLanguage: scholar.languages.map((l) => l.name),
    address: scholar.cityName
      ? {
          '@type': 'PostalAddress',
          addressLocality: scholar.cityName,
          addressRegion: scholar.stateName ?? undefined,
          addressCountry: scholar.countryName ?? undefined,
        }
      : undefined,
    alumniOf: scholar.institutions.map((i) => ({
      '@type': 'EducationalOrganization',
      name: i.name,
    })),
  };

  if (scholar.ratingCount >= 3) {
    personLd.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: scholar.ratingAvg,
      reviewCount: scholar.ratingCount,
      bestRating: 5,
      worstRating: 1,
    };
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript([
            personLd,
            breadcrumbLd([
              { name: 'Home', url: '/' },
              { name: 'Scholars', url: '/scholars' },
              { name: scholar.fullName, url: `/scholars/${scholar.slug}` },
            ]),
          ]),
        }}
      />

      {/* ── Header block ─────────────────────────────────────────────────── */}
      {/*
        ADR-013: a plain header on the page ground — back link, the arch avatar,
        the name, one line about them, and the verified line as text. The Arabic
        title is the only ornament. The single primary action is "Send an
        enquiry"; save and résumé are neutral beside it.
      */}
      <header>
        <Container className="flex flex-col gap-6 pt-4 pb-10 sm:pb-14">
          <nav aria-label="Breadcrumb" className="self-stretch text-start">
            <Link
              href="/scholars"
              className="inline-flex min-h-12 items-center gap-1.5 text-base font-semibold text-primary hover:underline"
            >
              <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
              {scholar.cityName ? `Back to teachers in ${scholar.cityName}` : 'Back to teachers'}
            </Link>
          </nav>

          <div className="flex flex-col items-center gap-8 text-center sm:flex-row sm:items-center sm:gap-10 sm:text-start">
            <MonogramAvatar
              name={scholar.fullName}
              src={scholar.avatarUrl}
              priority
              sizes="176px"
              className="h-[12rem] w-[10rem] lg:h-[12.9rem] lg:w-[10.6rem]"
            />

            <div className="flex min-w-0 flex-1 flex-col items-center gap-3 sm:items-start">
              <h1 className="type-display-lg max-w-[22ch] text-balance text-heading">
                {scholar.fullName}
              </h1>
              <TitlePills titles={scholar.titles} />
              {scholar.headline && (
                <p className="max-w-2xl text-xl text-pretty text-subtle-foreground">
                  {scholar.headline}
                </p>
              )}
              <p className="text-base text-subtle-foreground">
                {[
                  location,
                  scholar.teachesOnline && scholar.teachesOffline
                    ? 'Teaches online and in person'
                    : scholar.teachesOnline
                      ? 'Teaches online'
                      : 'Teaches in person',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <VerifiedLine
                size="lg"
                level={scholar.verificationLevel}
                verifiedAt={scholar.verifiedAt}
                className="justify-center text-center sm:justify-start sm:text-start"
              />
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-base text-muted-foreground sm:justify-start">
                {scholar.yearsExperience != null && (
                  <span data-tabular>{scholar.yearsExperience} years’ experience</span>
                )}
                {/* Rendered only when stated. `null` means the scholar declined,
                    and a declined answer must show as nothing. */}
                {scholar.maritalStatus && (
                  <span>{MARITAL_STATUS_LABEL[scholar.maritalStatus]}</span>
                )}
                {scholar.ratingCount > 0 ? (
                  <span className="flex items-center gap-1.5">
                    <Star
                      className="size-4 fill-[var(--color-gold-500)] text-[var(--color-gold-600)]"
                      aria-hidden="true"
                    />
                    <span className="font-semibold text-foreground" data-tabular>
                      {scholar.ratingAvg.toFixed(1)}
                    </span>
                    <span data-tabular>
                      ({scholar.ratingCount} {scholar.ratingCount === 1 ? 'review' : 'reviews'})
                    </span>
                  </span>
                ) : (
                  <span>No reviews yet</span>
                )}
                {scholar.responseRate != null && (
                  <span>Replies to {Math.round(scholar.responseRate * 100)}% of enquiries</span>
                )}
              </div>

              <div className="mt-2 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap">
                <Button asChild>
                  <a href="#enquire">
                    <MessageSquare aria-hidden="true" />
                    Send an enquiry
                  </a>
                </Button>
                {/* The one per-visitor thing in the header, so the one boundary in it.
                    The fallback holds the button's exact box so the row does not reflow. */}
                <Suspense fallback={<ProfileSaveFallback />}>
                  <ProfileSave scholarId={scholar.id} scholarName={scholar.fullName} />
                </Suspense>
                <Button asChild variant="neutral">
                  <Link href={`/scholars/${scholar.slug}/resume`}>
                    <FileText aria-hidden="true" />
                    Printable résumé
                  </Link>
                </Button>
              </div>
            </div>

            <TitleArabic titles={scholar.titles} />
          </div>
        </Container>
      </header>

      {/* ── Body ─────────────────────────────────────────────────────────── */}
      <Container className="pt-4 pb-28 sm:pt-6 lg:pb-16">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-16">
          <div className="flex min-w-0 flex-col gap-12 sm:gap-14">
            <VerificationLedger scholar={scholar} />
            <ServicesSection scholar={scholar} />
            <AboutSection scholar={scholar} />
            <AtAGlance scholar={scholar} />
            <CredentialsSection scholar={scholar} />
            <AvailabilitySection scholar={scholar} />
            {/* One report affordance per review (PRD TS-5). Injected as a slot
                rather than imported inside `features/scholars`, which may not
                reach into a sibling slice. */}
            <ReviewsSection
              scholar={scholar}
              reviews={reviews}
              renderReport={(reviewId) => (
                <ReportControl
                  subjectType="review"
                  subjectId={reviewId}
                  subjectLabel="this review"
                  returnTo={profilePath}
                />
              )}
            />

            <SchoolOfThought scholar={scholar} />

            {/*
              "Report this profile" — the public half of PRD TS-5, and one of the
              two mitigations the PRD names against fake credentials slipping
              through review (§9). Deliberately quiet and at the end: it must be
              findable by someone who came looking for it, without implying to
              everyone else that there is something wrong here. It stays after
              the reviews in document order, as it was in the sidebar.
            */}
            <div className="flex flex-col items-start gap-2 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
              <p className="text-sm leading-relaxed text-muted-foreground">
                Something here look wrong? Tell us. Anything involving a child’s safety goes
                straight to a restricted queue.
              </p>
              <div className="shrink-0">
                <ReportControl
                  subjectType="scholar"
                  subjectId={scholar.id}
                  subjectLabel="this profile"
                  returnTo={profilePath}
                />
              </div>
            </div>
          </div>

          {/*
            The enquiry card. The aside stretches to the full row so the card
            inside it has room to stick; only the card is sticky, and it holds
            nothing but the price and the form, so it fits a laptop viewport
            whole (the facts moved to <AtAGlance> for that reason).
          */}
          <aside id="enquire" className="scroll-mt-24" aria-labelledby="enquire-title">
            <Card
              variant="flat"
              className="rounded-[var(--radius-xl)] shadow-[0_24px_50px_-32px_rgb(11_77_58/0.55)] lg:sticky lg:top-24"
            >
              <div className="border-b border-border px-6 pt-6 pb-5">
                <h2 id="enquire-title" className="sr-only">
                  Enquire with {shortName}
                </h2>
                <p className="font-display text-3xl leading-tight text-heading">
                  {fromRate ?? 'On request'}
                </p>
                <p className="mt-3 flex items-start gap-2 text-base text-subtle-foreground">
                  <Lock className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />
                  Free to ask. Your phone and email stay private until {shortName} accepts.
                </p>
              </div>
              <CardContent className="flex flex-col gap-4 p-6">
                {/* No <Suspense>, because `Enquiry` is synchronous: it reads
                    nothing per-visitor, and `EnquiryForm` lets the *action*
                    decide whether the sender is signed in. A boundary here would
                    punch a dynamic hole through an otherwise fully cached profile
                    for no gain.
                    (An earlier version of this comment blamed a framework
                    hydration defect and cited ADR-003. That ADR is withdrawn —
                    the "defect" was an unpainted browser tab. The reason above is
                    the real one and is sufficient on its own.) */}
                <Enquiry scholar={scholar} />

                {/* A masjid committee comparing candidates wants something it can
                    circulate offline. Contact details are not on it — the résumé
                    reads the same public projection this page does (TS-1). */}
                <Link
                  href={`/scholars/${scholar.slug}/resume`}
                  className="flex min-h-12 items-center justify-center gap-1.5 border-t border-border pt-4 text-base font-semibold text-primary underline-offset-4 hover:underline"
                >
                  <FileText className="size-4" aria-hidden="true" />
                  Printable résumé
                </Link>
              </CardContent>
            </Card>
          </aside>
        </div>
      </Container>

      {/* ── Mobile action bar ───────────────────────────────────────────── */}
      {/* Below `lg:` the enquiry card is far down the page, so the one action
          that matters is pinned. Desktop has the sticky card instead. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3">
          <p className="flex min-w-0 flex-col">
            <span className="text-sm text-muted-foreground">Fees</span>
            <span className="truncate font-display text-lg leading-tight">
              {fromRate ?? 'On request'}
            </span>
          </p>
          <Button asChild className="shrink-0">
            <a href="#enquire">
              <MessageSquare aria-hidden="true" />
              Enquire
            </a>
          </Button>
        </div>
      </div>

      {/* ── Similar ──────────────────────────────────────────────────────── */}
      {similar.length > 0 && (
        <Section
          tone="tint"
          overline="Also worth seeing"
          title="Similar scholars"
          titleSize="compact"
          align="start"
          rule
          action={
            <Button asChild variant="outline">
              <Link href="/scholars">
                Browse all <ArrowRight data-icon="trailing" aria-hidden="true" />
              </Link>
            </Button>
          }
        >
          <Stagger
            as="ul"
            itemAs="li"
            itemClassName="h-full"
            className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
          >
            {similar.map((s) => (
              <ScholarCard key={s.id} scholar={s} />
            ))}
          </Stagger>
        </Section>
      )}
    </>
  );
}

/**
 * The enquiry composer.
 *
 * Reads the session, so it is dynamic — hence its own Suspense boundary. The
 * rest of the profile stays in the static shell (ADR-001).
 *
 * Services that involve children are filtered out for an unverified scholar
 * (PRD TS-2). createBooking re-checks this; offering an option the server will
 * refuse is its own kind of dishonesty.
 */
function Enquiry({ scholar }: { scholar: ScholarProfile }) {
  const verified =
    scholar.verificationLevel === 'document_verified' ||
    scholar.verificationLevel === 'institution_endorsed';

  const services = scholar.services
    .filter((s) => verified || !s.involvesMinors)
    .map((s) => ({ id: s.serviceId, name: s.name, involvesMinors: s.involvesMinors }));

  return (
    <EnquiryForm
      scholarSlug={scholar.slug}
      scholarName={stripHonorifics(scholar.fullName)}
      services={services}
      canBook={services.length > 0}
    />
  );
}
