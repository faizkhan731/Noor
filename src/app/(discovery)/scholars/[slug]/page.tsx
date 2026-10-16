import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  ChevronRight,
  Clock,
  FileText,
  Lock,
  MapPin,
  MessageSquare,
  Star,
} from 'lucide-react';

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
  TitlePills,
} from '@/features/scholars/components/profile-sections';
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
import { GeometricPattern } from '@/shared/islamic/geometric-pattern';
import { MihrabFrame } from '@/shared/islamic/mihrab-frame';
import { SanadBadge } from '@/shared/islamic/sanad-badge';
import { Container } from '@/shared/layout/container';
import { Section } from '@/shared/layout/section';
import { Enter } from '@/shared/motion/enter';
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

      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      {/*
        Ink, centred, and framed like a niche — the profile's portrait stands
        where a mihrab would. Same grammar as PageHeader (ink, vignetted geometry,
        niches in the `xl:` margins, the entrance sequence), so a profile reads as
        part of the site rather than a template.

        The muqarnas that used to close this band is gone (ADR-008: one
        full-bleed band per page at most, and a profile has no register change to
        spend it on). The ink's gold hairline is the separator.
      */}
      <header className="grain relative overflow-hidden border-b border-[var(--ornament-gold-line)] surface-ink">
        {/* Zone 2: the quiet tier, vignetted to nothing under the name. */}
        <GeometricPattern
          motif="zellige"
          scale={120}
          tone="ink-quiet"
          strokeWidth={1.3}
          fade="vignette"
        />
        <MihrabFrame
          variant="mihrab"
          className="start-[5%] bottom-0 hidden h-[72%] max-h-80 w-auto xl:block xl:aspect-[5/7]"
        />
        <MihrabFrame
          variant="mihrab"
          className="end-[5%] bottom-0 hidden h-[72%] max-h-80 w-auto xl:block xl:aspect-[5/7]"
        />

        <Container className="relative flex flex-col items-center gap-5 pt-8 pb-14 text-center sm:pb-20">
          <nav aria-label="Breadcrumb" className="self-stretch text-start">
            <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
              <li>
                <Link href="/scholars" className="link-underline hover:text-foreground">
                  Scholars
                </Link>
              </li>
              {scholar.cityName && (
                <>
                  <li aria-hidden="true">
                    <ChevronRight className="size-3.5 rtl:-scale-x-100" />
                  </li>
                  <li>{scholar.cityName}</li>
                </>
              )}
              <li aria-hidden="true">
                <ChevronRight className="size-3.5 rtl:-scale-x-100" />
              </li>
              <li aria-current="page" className="max-w-[24ch] truncate text-subtle-foreground">
                {scholar.fullName}
              </li>
            </ol>
          </nav>

          <Enter step={0} className="mt-2">
            <MonogramAvatar
              name={scholar.fullName}
              src={scholar.avatarUrl}
              priority
              sizes="176px"
              className="h-48 w-[9.25rem] sm:h-56 sm:w-[10.75rem]"
            />
          </Enter>

          <Enter step={1} className="flex flex-col items-center gap-3">
            <SanadBadge
              level={scholar.verificationLevel}
              verifiedAt={scholar.verifiedAt}
              size="lg"
            />
          </Enter>

          <Enter lcp step={2} as="h1" className="max-w-[22ch] type-display-lg text-balance">
            {scholar.fullName}
          </Enter>

          <Enter step={3} className="flex flex-col items-center gap-4">
            <TitlePills titles={scholar.titles} />
            {scholar.headline && (
              <p className="type-lede max-w-2xl text-pretty text-subtle-foreground">
                {scholar.headline}
              </p>
            )}
          </Enter>

          <Enter
            step={4}
            className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-subtle-foreground"
          >
            {location && (
              <span className="flex items-center gap-1.5">
                <MapPin className="size-4 text-[var(--accent-text)]" aria-hidden="true" />
                {location}
              </span>
            )}
            {scholar.yearsExperience != null && (
              <span className="flex items-center gap-1.5" data-tabular>
                <Briefcase className="size-4 text-[var(--accent-text)]" aria-hidden="true" />
                {scholar.yearsExperience} years’ experience
              </span>
            )}
            {/* Rendered only when stated. `null` means the scholar declined,
                and a declined answer must show as nothing — not as
                "Single", and not as an empty slot inviting the reader to
                wonder. */}
            {scholar.maritalStatus && <span>{MARITAL_STATUS_LABEL[scholar.maritalStatus]}</span>}
            {scholar.ratingCount > 0 ? (
              <span className="flex items-center gap-1.5">
                <Star
                  className="size-4 fill-[var(--color-gold-400)] text-[var(--color-gold-400)]"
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
              <span className="flex items-center gap-1.5">
                <Clock className="size-4 text-[var(--accent-text)]" aria-hidden="true" />
                Replies to {Math.round(scholar.responseRate * 100)}% of enquiries
              </span>
            )}
          </Enter>

          <Enter
            step={5}
            className="mt-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center"
          >
            <Button asChild size="lg" shape="pill" variant="gold">
              <a href="#enquire">
                <MessageSquare aria-hidden="true" />
                Send an enquiry
              </a>
            </Button>
            {/* The one per-visitor thing in the hero, so the one boundary in it.
                Everything around it stays in the cached shell; the fallback holds
                the button's exact box so the row does not reflow (UF-1). */}
            <Suspense fallback={<ProfileSaveFallback />}>
              <ProfileSave scholarId={scholar.id} scholarName={scholar.fullName} />
            </Suspense>
            <Button asChild size="lg" shape="pill" variant="outline">
              <Link href={`/scholars/${scholar.slug}/resume`}>
                <FileText aria-hidden="true" />
                Printable résumé
              </Link>
            </Button>
          </Enter>
        </Container>
      </header>

      {/* ── Body ─────────────────────────────────────────────────────────── */}
      <Container className="py-12 sm:py-16">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-16">
          <div className="flex min-w-0 flex-col gap-14 sm:gap-16">
            <AtAGlance scholar={scholar} />
            <AboutSection scholar={scholar} />
            <CredentialsSection scholar={scholar} />
            <ServicesSection scholar={scholar} />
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
            <Card variant="raised" className="edge-gold lg:sticky lg:top-24">
              <div className="rounded-t-xl border-b border-border bg-tint px-6 pt-5 pb-5">
                <h2 id="enquire-title" className="type-overline">
                  Enquire with {shortName}
                </h2>
                {fromRate ? (
                  <p className="mt-2 font-display text-3xl leading-tight">{fromRate}</p>
                ) : (
                  <p className="mt-2 font-display text-2xl leading-tight">Rates on request</p>
                )}
                <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed font-medium text-foreground">
                  <BadgeCheck className="mt-px size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  Free to ask. Sending an enquiry costs you nothing.
                </p>
                <p className="mt-1.5 flex items-start gap-2 text-xs leading-relaxed text-subtle-foreground">
                  <Lock className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                  Neither of you sees the other’s phone or email until {shortName} accepts.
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
                  className="flex items-center justify-center gap-1.5 border-t border-border pt-4 text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  <FileText className="size-4" aria-hidden="true" />
                  Printable résumé
                </Link>
              </CardContent>
            </Card>
          </aside>
        </div>
      </Container>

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
