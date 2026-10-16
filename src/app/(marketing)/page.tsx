import { Suspense } from 'react';

import { CompanionSection } from '@/features/islamic/companion-section';
import { CtaBand } from '@/features/marketing/components/cta-band';
import { Faq } from '@/features/marketing/components/faq';
import {
  FeaturedScholars,
  FeaturedScholarsSkeleton,
} from '@/features/marketing/components/featured-scholars';
import { Hero } from '@/features/marketing/components/hero';
import { HowItWorks } from '@/features/marketing/components/how-it-works';
import {
  PopularCities,
  PopularCitiesSkeleton,
} from '@/features/marketing/components/popular-cities';
import { ServicesDirectory } from '@/features/marketing/components/services-directory';
import { Testimonials } from '@/features/marketing/components/testimonials';
import { TrustStrip, TrustStripSkeleton } from '@/features/marketing/components/trust-strip';
import { FAQS } from '@/features/marketing/faq-data';
import { getCatalogue } from '@/features/search/queries';
import { faqPageLd, jsonLdScript, organizationLd, websiteLd } from '@/lib/seo/json-ld';
import { GeometricBand } from '@/shared/islamic/geometric-band';

/**
 * Home.
 *
 * Under Cache Components every section here is either statically prerendered or
 * cached (`use cache` inside the query functions), so the whole page ships as a
 * static shell. The <Suspense> boundaries are the contract that keeps it that
 * way: when these queries become real Supabase calls at M0b, any that turn out
 * to be uncacheable will stream into a geometry-matched skeleton instead of
 * blocking the shell — no code change required here.
 */
export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript([organizationLd(), websiteLd(), faqPageLd(FAQS)]),
        }}
      />

      <Hero />

      <Suspense fallback={<TrustStripSkeleton />}>
        <TrustStrip />
      </Suspense>

      {/*
        Sections are separated by their ground, not by friezes (ADR-008):
        ink hero → page → tint (featured) → page (cities) → sunken (services) →
        tint (testimonials) → the one band → sunken (companion) → page (FAQ,
        closing panel).
      */}
      <HowItWorks />

      <Suspense fallback={<FeaturedScholarsSkeleton />}>
        <FeaturedScholars />
      </Suspense>

      <Suspense fallback={<PopularCitiesSkeleton />}>
        <PopularCities />
      </Suspense>

      {/* `#services`, the header's "Services" link. Cached (`getCatalogue` is
          `'use cache'`), so it prerenders into the shell — no boundary, for the
          reason given below. */}
      <Services />

      {/*
        No <Suspense> around these two, deliberately.

        Both read only from cached queries, so they prerender into the static
        shell. Wrapping them punched a dynamic hole for no benefit — and because
        the fallback was `null`, a hole that never filled rendered as *nothing*:
        both sections were absent from the page for weeks without a skeleton, a
        blank space, or a console error to show for it.

        The rule this leaves behind: a boundary earns its place only when the
        thing inside it is genuinely uncacheable, and its fallback must occupy
        space. `fallback={null}` makes a stuck boundary invisible.
      */}
      <Testimonials />

      {/* The page's one full-width band (ADR-008), where the page changes
          register: the marketplace above, the daily companion below. Nothing
          sits on a band, which is why it can run at the middle tier where a
          plane behind copy cannot. */}
      <GeometricBand motif="strapwork" height="sm" tone="ink" />

      {/* Below the marketplace content, deliberately: the product is a trust
          rail first, and a companion second. */}
      <CompanionSection />

      <Faq />

      <CtaBand />
    </>
  );
}

/**
 * The catalogue read stays in the app layer and the section takes a view-model:
 * a marketing component never reaches into the search slice itself.
 */
async function Services() {
  const { services } = await getCatalogue();
  return (
    <ServicesDirectory
      services={services.map((s) => ({ slug: s.slug, name: s.name, category: s.category }))}
    />
  );
}
