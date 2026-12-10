import type { Metadata } from 'next';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { ArrowRight, MapPin, SlidersHorizontal } from 'lucide-react';

import { SCHOLAR_TITLES } from '@/config/site';
import { ScholarCard } from '@/features/scholars/components/scholar-card';
import {
  getAllCities,
  getCatalogue,
  getCityBySlug,
  getScholarsByCity,
} from '@/features/search/queries';
import { DirectoryHeader } from '@/features/search/components/directory-header';
import { buildUrl, EMPTY_FILTERS } from '@/features/search/search-params';
import { breadcrumbLd, jsonLdScript } from '@/lib/seo/json-ld';
import { NotFoundState } from '@/shared/feedback/not-found-state';
import { Arch } from '@/shared/islamic/arch';
import { OrnamentDivider } from '@/shared/islamic/ornament-divider';
import { Container } from '@/shared/layout/container';
import { Section } from '@/shared/layout/section';
import { chipVariants } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';

/**
 * City landing pages.
 *
 * These are the SEO moat: "hafiz in lucknow" is the query this product must own,
 * and a client-rendered search page cannot. Each is statically generated with a
 * `city:<slug>` cache tag, so publishing a profile invalidates exactly the
 * cities it affects.
 */
export async function generateStaticParams() {
  const cities = await getAllCities(200);
  // Same guard as the scholar route: an empty array is a hard error under
  // Cache Components, and an unseeded database must not break the route.
  return cities.length > 0
    ? cities.map((c) => ({ country: c.countrySlug, state: c.stateSlug, city: c.slug }))
    : [{ country: 'india', state: '__none__', city: '__none__' }];
}

export async function generateMetadata(
  props: PageProps<'/[country]/[state]/[city]'>,
): Promise<Metadata> {
  const { city: citySlug, state, country } = await props.params;
  const city = await getCityBySlug(citySlug);
  // Also `noindex`: an unknown city, or a real city under the wrong state, answers
  // 200 on this route (see `shared/feedback/not-found-state.tsx`), and every wrong
  // permutation of the URL would otherwise be indexable duplicate content.
  if (!city || city.stateSlug !== state || city.countrySlug !== country) {
    return { title: 'City not found', robots: { index: false, follow: true } };
  }

  return {
    title: `Hafiz, Imams and Islamic teachers in ${city.name}`,
    description: `Find verified Hafiz, Qari, Alim, Mufti and Qur’an teachers in ${city.name}, ${city.stateName}. Credentials reviewed by hand.`,
    alternates: { canonical: `/${country}/${state}/${citySlug}` },
  };
}

export default async function CityPage(props: PageProps<'/[country]/[state]/[city]'>) {
  const { city: citySlug, state, country } = await props.params;
  const city = await getCityBySlug(citySlug);

  /* A city that exists but sits under the wrong state/country in the URL must not
     render as itself — otherwise every wrong permutation becomes a duplicate page
     competing with the canonical one. `generateMetadata` marks these `noindex`,
     which is what actually keeps them out of the index: `notFound()` cannot be
     used here because it answers a bare-text 500 on this route (measurement in
     `shared/feedback/not-found-state.tsx`). */
  if (!city || city.stateSlug !== state || city.countrySlug !== country) {
    return (
      <NotFoundState
        title="We do not have that city"
        description="The address may be out of date, or the city may sit under a different state. Browse the directory and we will show you who is nearby."
      />
    );
  }

  const filters = { ...EMPTY_FILTERS, city: citySlug };
  const cityPath = `/${country}/${state}/${citySlug}`;
  const { items, total } = await getScholarsByCity(citySlug);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(
            breadcrumbLd([
              { name: 'Home', url: '/' },
              { name: 'Scholars', url: '/scholars' },
              { name: city.stateName, url: `/scholars?state=${city.stateSlug}` },
              { name: city.name, url: `/${country}/${state}/${citySlug}` },
            ]),
          ),
        }}
      />

      <DirectoryHeader
        overline={city.stateName}
        title={`Islamic scholars in ${city.name}`}
        description={
          total > 0
            ? `${total} ${total === 1 ? 'scholar is' : 'scholars are'} listed in ${city.name}. Every verified profile has had its certificates checked by a person at Noor.`
            : `No scholars are listed in ${city.name} yet. Many teach online from nearby cities, and we would like to hear who you are looking for.`
        }
      >
        <Button asChild>
          <Link href={buildUrl('/scholars', filters)}>
            <SlidersHorizontal aria-hidden="true" />
            Search and filter
          </Link>
        </Button>
      </DirectoryHeader>

      <Container className="py-10 sm:py-14">
        {items.length > 0 ? (
          <>
            {/* The grid goes straight from the page h1 to each card's h3, which
                axe flags as a skipped level. Real sr-only text rather than an
                aria-label: a heading needs an accessible name from content, and
                the visible design has no room for a title here. */}
            <h2 className="sr-only">Scholars in {city.name}</h2>
            {/* Same CSS cascade as /scholars: server-rendered, never held
                invisible for hydration, capped at six steps. */}
            <ul className="mx-auto flex max-w-4xl flex-col gap-5">
              {items.map((s, i) => (
                <li
                  key={s.id}
                  className="enter-fade-up"
                  style={{ '--enter-step': Math.min(i, 6) } as CSSProperties}
                >
                  <ScholarCard scholar={s} priority={i < 3} layout="row" />
                </li>
              ))}
            </ul>
            {total > items.length && (
              <div className="mt-10 flex justify-center">
                <Button asChild variant="outline">
                  <Link href={buildUrl('/scholars', filters)}>
                    See all {total} scholars in {city.name}
                    <ArrowRight data-icon="trailing" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center gap-6 rounded-[var(--radius-xl)] border border-border bg-surface px-6 py-12 text-center sm:px-10">
            <Arch bordered className="grid h-28 w-22 place-items-center bg-tint text-primary">
              <MapPin className="mt-3 size-8" aria-hidden="true" />
            </Arch>
            <p className="max-w-prose text-pretty text-subtle-foreground">
              We are seeding cities one at a time rather than claiming national coverage we do not
              have. Scholars who teach online can usually help wherever you are.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button asChild>
                <Link href={buildUrl('/scholars', { ...EMPTY_FILTERS, mode: 'online' })}>
                  Scholars who teach online
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/contact">Tell us who you need</Link>
              </Button>
            </div>
          </div>
        )}
      </Container>

      {/* Interlinking: by title and by service within this city, and to other
          cities. Without it each city page is an orphan and the long tail never
          gets crawled.

          These used to point at `/scholars?city=…&title=…`. They now point at the
          real `/[country]/[state]/[city]/[category]` pages (C16), which is what
          makes that tree reachable by a crawler at all — a page in the sitemap
          with no internal link into it is a page nobody finds. The filtered
          search is still one click away from every leaf. */}
      <Section
        overline="Refine"
        title={`Browse ${city.name} by title and service`}
        titleSize="compact"
        align="start"
        rule
        tone="sunken"
      >
        <h3 className="mb-4 type-h3 text-heading">By title</h3>
        <ul className="flex flex-wrap gap-2.5">
          {SCHOLAR_TITLES.map((t) => (
            <li key={t.value}>
              <Link href={`${cityPath}/${t.value}`} className={CHIP}>
                {t.label} in {city.name}
              </Link>
            </li>
          ))}
        </ul>

        <h3 className="mt-8 mb-4 type-h3 text-heading">By what you need</h3>
        <ServiceChips cityPath={cityPath} cityName={city.name} />

        <OrnamentDivider size="sm" className="my-10" />

        <NearbyCities currentSlug={city.slug} stateName={city.stateName} />
      </Section>
    </>
  );
}

/** One chip treatment, so the two lists cannot drift apart visually. */
const CHIP = chipVariants();

/**
 * Service chips, from the live catalogue rather than a hardcoded list — a service
 * an admin deactivates must stop being advertised without a deploy.
 */
async function ServiceChips({ cityPath, cityName }: { cityPath: string; cityName: string }) {
  const { services } = await getCatalogue();
  if (services.length === 0) return null;

  return (
    <ul className="flex flex-wrap gap-2.5">
      {services.map((s) => (
        <li key={s.slug}>
          <Link href={`${cityPath}/${s.slug}`} className={CHIP}>
            {s.name} in {cityName}
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function NearbyCities({
  currentSlug,
  stateName,
}: {
  currentSlug: string;
  stateName: string;
}) {
  const cities = await getAllCities(60);
  const nearby = cities.filter((c) => c.slug !== currentSlug && c.stateName === stateName);
  const others = cities.filter((c) => c.slug !== currentSlug && c.stateName !== stateName);
  const shown = [...nearby, ...others].slice(0, 12);

  if (shown.length === 0) return null;

  return (
    <>
      <h3 className="mb-4 type-h3 text-heading">Other cities</h3>
      <ul className="flex flex-wrap gap-2">
        {shown.map((c) => (
          <li key={c.id}>
            <Link
              href={`/${c.countrySlug}/${c.stateSlug}/${c.slug}`}
              className={chipVariants({ variant: 'quiet', size: 'sm' })}
            >
              <MapPin aria-hidden="true" />
              {c.name}
              {c.scholarCount > 0 && (
                <span data-tabular className="text-muted-foreground">
                  {c.scholarCount}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
