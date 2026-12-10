import type { Metadata } from 'next';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { ArrowRight, MapPin, SlidersHorizontal } from 'lucide-react';

import { ScholarCard } from '@/features/scholars/components/scholar-card';
import { categoryFilters, categoryHeading, categoryNoun } from '@/features/search/categories';
import {
  getAllCities,
  getCityBySlug,
  getCityCategoryPairs,
  getScholarsByCityAndCategory,
  resolveCategory,
} from '@/features/search/queries';
import { DirectoryHeader } from '@/features/search/components/directory-header';
import { buildUrl, EMPTY_FILTERS } from '@/features/search/search-params';
import { breadcrumbLd, jsonLdScript, serviceLd } from '@/lib/seo/json-ld';
import { NotFoundState } from '@/shared/feedback/not-found-state';
import { Arch } from '@/shared/islamic/arch';
import { OrnamentDivider } from '@/shared/islamic/ornament-divider';
import { Container } from '@/shared/layout/container';
import { Section } from '@/shared/layout/section';
import { chipVariants } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';

/**
 * City × category landing pages — the larger half of the programmatic-SEO surface
 * (docs/02 C16, P0; the PRD calls this tree the product's entire SEO moat).
 *
 * `[category]` is a scholar **title** or a **service**; `features/search/
 * categories.ts` explains why, and what the planning suite is ambiguous about.
 *
 * Everything here is determined by route params, so the whole page is cacheable
 * and there is not a single `<Suspense>` boundary — punching a dynamic hole
 * through a page whose entire content is a function of its URL would cost
 * something and buy nothing.
 */
export async function generateStaticParams() {
  const pairs = await getCityCategoryPairs();

  // Same guard as the city and scholar routes: an empty array throws
  // EmptyGenerateStaticParamsError under Cache Components and 500s the whole
  // route, which is exactly the state of a deployment before anyone has
  // published. The sentinel resolves to notFound() instead.
  return pairs.length > 0
    ? pairs.map((p) => ({
        country: p.countrySlug,
        state: p.stateSlug,
        city: p.citySlug,
        category: p.categorySlug,
      }))
    : [{ country: 'india', state: '__none__', city: '__none__', category: '__none__' }];
}

export async function generateMetadata(
  props: PageProps<'/[country]/[state]/[city]/[category]'>,
): Promise<Metadata> {
  const { country, state, city: citySlug, category: categorySlug } = await props.params;
  const [city, category] = await Promise.all([
    getCityBySlug(citySlug),
    resolveCategory(categorySlug),
  ]);

  if (!city || !category || city.stateSlug !== state || city.countrySlug !== country) {
    return { title: 'Not found', robots: { index: false, follow: true } };
  }

  const { total } = await getScholarsByCityAndCategory(citySlug, category);
  const heading = categoryHeading(category, city.name);

  return {
    title: heading,
    description:
      total > 0
        ? `${total} ${categoryNoun(category, total)} in ${city.name}, ${city.stateName}. Certificates checked by hand at Noor.`
        : `Looking for ${category.label.toLowerCase()} in ${city.name}? Tell us what you need, or see teachers who work online.`,
    alternates: { canonical: `/${country}/${state}/${citySlug}/${categorySlug}` },
    /*
      An empty leaf is thin content, and thousands of thin leaves is how a
      programmatic-SEO tree turns from an asset into a liability. So a page with
      nobody on it stays out of the index until it has somebody — it is still
      reachable, still linked, still useful to a person who followed a chip. The
      city hub above it is always indexable, because a city is worth a page even
      before its first teacher.

      Stated positively in both branches rather than left `undefined` for the
      indexable case: a metadata field set to `undefined` in a page *clears* the
      root layout's value instead of inheriting it, so the leaf emitted no
      `<meta name="robots">` at all while every other page emits `index, follow`.
      Harmless in effect — absent means indexable — but silently inconsistent, and
      an absent tag is indistinguishable from a bug when you are debugging one.
    */
    robots: total > 0 ? { index: true, follow: true } : { index: false, follow: true },
  };
}

export default async function CityCategoryPage(
  props: PageProps<'/[country]/[state]/[city]/[category]'>,
) {
  const { country, state, city: citySlug, category: categorySlug } = await props.params;

  const [city, category] = await Promise.all([
    getCityBySlug(citySlug),
    resolveCategory(categorySlug),
  ]);

  /* A city under the wrong state/country, or a category that is neither a title
     nor an active service, must not render as a real page — otherwise every wrong
     permutation becomes duplicate content competing with the canonical one, and
     this route has by far the largest URL space in which to get that wrong.
     `generateMetadata` marks them `noindex`; `notFound()` is unavailable because it
     answers a bare-text 500 here (see `shared/feedback/not-found-state.tsx`). */
  if (!city || !category || city.stateSlug !== state || city.countrySlug !== country) {
    return (
      <NotFoundState
        title="We do not have that page"
        description="That combination of city and speciality is not one we recognise. Search the directory and we will show you who is closest."
        action={
          city && city.stateSlug === state && city.countrySlug === country
            ? { href: `/${country}/${state}/${citySlug}`, label: `Everyone in ${city.name}` }
            : undefined
        }
      />
    );
  }

  const filters = categoryFilters(category, citySlug);
  const { items, total } = await getScholarsByCityAndCategory(citySlug, category);

  const path = `/${country}/${state}/${citySlug}/${categorySlug}`;
  const cityPath = `/${country}/${state}/${citySlug}`;
  const heading = categoryHeading(category, city.name);

  const structuredData: object[] = [
    breadcrumbLd([
      { name: 'Home', url: '/' },
      { name: 'Scholars', url: '/scholars' },
      { name: city.stateName, url: `/scholars?state=${city.stateSlug}` },
      { name: city.name, url: cityPath },
      { name: category.label, url: path },
    ]),
  ];

  if (category.kind === 'service') {
    structuredData.push(
      serviceLd({
        name: category.label,
        description: `${category.label} in ${city.name}, delivered by Islamic scholars whose credentials Noor has reviewed by hand.`,
        cityName: city.name,
        regionName: city.stateName,
        url: path,
      }),
    );
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(structuredData) }}
      />

      <DirectoryHeader
        overline={`${city.name} · ${city.stateName}`}
        title={heading}
        description={
          total > 0
            ? `${total} ${categoryNoun(category, total)} in ${city.name}. Every verified profile has had its certificates checked by a person at Noor.`
            : `No one is listed for ${category.label.toLowerCase()} in ${city.name} yet. Many scholars teach online from nearby cities, and we would like to hear who you are looking for.`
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
            {/* See the note on the city page: without this the grid skips from
                the page h1 straight to each card's h3. */}
            <h2 className="sr-only">{heading}</h2>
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
                    See all {total} in {city.name}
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
              We seed cities one at a time rather than claiming coverage we do not have. Scholars
              who teach online can usually help wherever you are — and if you post what you need,
              teachers reply to you instead.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button asChild>
                <Link href={buildUrl('/scholars', { ...filters, city: undefined })}>
                  {category.label} anywhere
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={buildUrl('/scholars', { ...EMPTY_FILTERS, mode: 'online' })}>
                  Teachers who work online
                </Link>
              </Button>
              <Button asChild variant="ghost">
                <Link href={cityPath}>Everyone in {city.name}</Link>
              </Button>
            </div>
          </div>
        )}
      </Container>

      {/* Interlinking. Without it every leaf of this tree is an orphan and the
          long tail never gets crawled — the same reason the city page carries its
          own chip list. */}
      <Section
        overline="Keep looking"
        title={`More in ${city.name}`}
        titleSize="compact"
        align="start"
        rule
        tone="sunken"
      >
        <SiblingCategories cityPath={cityPath} citySlug={citySlug} currentSlug={categorySlug} />
        <OrnamentDivider size="sm" className="my-10" />
        <SameCategoryElsewhere
          categorySlug={categorySlug}
          categoryLabel={category.label}
          currentCity={citySlug}
        />
      </Section>
    </>
  );
}

/** The other categories that have somebody in this city. */
async function SiblingCategories({
  cityPath,
  citySlug,
  currentSlug,
}: {
  cityPath: string;
  citySlug: string;
  currentSlug: string;
}) {
  const pairs = await getCityCategoryPairs();
  const here = pairs.filter((p) => p.citySlug === citySlug && p.categorySlug !== currentSlug);

  const siblings = (
    await Promise.all(
      here.slice(0, 14).map(async (p) => {
        const category = await resolveCategory(p.categorySlug);
        return category ? { slug: p.categorySlug, label: category.label } : null;
      }),
    )
  ).filter((c): c is { slug: string; label: string } => c !== null);

  return (
    <>
      <h3 className="mb-4 type-h3 text-heading">Other searches in this city</h3>
      {siblings.length > 0 ? (
        <ul className="flex flex-wrap gap-2.5">
          {siblings.map((c) => (
            <li key={c.slug}>
              <Link href={`${cityPath}/${c.slug}`} className={chipVariants()}>
                {c.label}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nothing else is listed in this city yet.{' '}
          <Link href={cityPath} className="text-primary underline underline-offset-4">
            See the city page
          </Link>
          .
        </p>
      )}
    </>
  );
}

/** The same category in the cities that have somebody for it. */
async function SameCategoryElsewhere({
  categorySlug,
  categoryLabel,
  currentCity,
}: {
  categorySlug: string;
  categoryLabel: string;
  currentCity: string;
}) {
  const [pairs, cities] = await Promise.all([getCityCategoryPairs(), getAllCities(500)]);
  const nameBySlug = new Map(cities.map((c) => [c.slug, c.name]));

  const elsewhere = pairs
    .filter((p) => p.categorySlug === categorySlug && p.citySlug !== currentCity)
    .slice(0, 12);

  if (elsewhere.length === 0) return null;

  return (
    <>
      <h3 className="mb-4 type-h3 text-heading">{categoryLabel} in other cities</h3>
      <ul className="flex flex-wrap gap-2.5">
        {elsewhere.map((p) => (
          <li key={`${p.citySlug}/${p.categorySlug}`}>
            <Link
              href={`/${p.countrySlug}/${p.stateSlug}/${p.citySlug}/${p.categorySlug}`}
              className={chipVariants({ variant: 'quiet', size: 'sm' })}
            >
              <MapPin aria-hidden="true" />
              {nameBySlug.get(p.citySlug) ?? p.citySlug}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
