import Link from 'next/link';
import { ArrowRight, ArrowUpRight, MapPin } from 'lucide-react';

import { getPopularCities } from '@/features/scholars/queries';
import { Section } from '@/shared/layout/section';
import { Stagger } from '@/shared/motion/stagger';
import { Skeleton } from '@/shared/ui/skeleton';

/**
 * Browse-by-city tiles.
 *
 * Each tile is one link — the whole surface — with the hover lift and gold
 * edge from `lift-gold` (CSS, so this stays a server component). No pattern
 * inside the tile: it carries a name and a count, which is Zone 3, and Zone 3
 * gets no ornament (ADR-007). The richness comes from depth and the arch-headed
 * pin, not from a texture behind text.
 */
export async function PopularCities() {
  const cities = await getPopularCities(8);

  return (
    <Section
      overline="Browse by city"
      title="Scholars near you"
      description="Each city has its own page, so you can share a link to exactly what you searched for."
      align="start"
      rule
    >
      <Stagger
        as="ul"
        itemAs="li"
        variant="scale"
        gap={0.05}
        className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
        itemClassName="h-full"
      >
        {cities.map((city) => (
          <Link
            key={city.id}
            href={`/${city.countrySlug}/${city.stateSlug}/${city.slug}`}
            className="group relative flex h-full lift-gold flex-col gap-4 rounded-xl border border-border bg-surface p-4 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] sm:p-6"
          >
            <span className="flex items-start justify-between gap-3">
              <span
                aria-hidden="true"
                className="grid size-11 shrink-0 place-items-center bg-primary-subtle arch-pointed text-primary-subtle-foreground"
              >
                <MapPin className="mt-1 size-4.5" />
              </span>
              <span
                aria-hidden="true"
                className="grid size-8 place-items-center rounded-full border border-border text-muted-foreground transition-colors duration-200 group-hover:border-primary/40 group-hover:bg-primary group-hover:text-primary-foreground"
              >
                <ArrowUpRight className="size-4" />
              </span>
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="font-display text-xl leading-tight text-foreground">
                {city.name}
              </span>
              <span className="text-sm text-muted-foreground">{city.stateName}</span>
            </span>
            <span className="mt-auto flex items-center gap-2 border-t border-border pt-3 text-sm">
              <span className="font-semibold text-primary" data-tabular>
                {city.scholarCount}
              </span>
              <span className="text-muted-foreground">
                {city.scholarCount === 1 ? 'scholar' : 'scholars'}
              </span>
            </span>
          </Link>
        ))}
        {/* The closing tile: every other city, through the directory itself. */}
        <Link
          href="/scholars"
          className="group relative flex h-full lift-gold flex-col justify-between gap-4 rounded-xl border border-primary/15 bg-tint p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] sm:p-6"
        >
          <span className="font-display text-xl leading-tight text-foreground">
            Every other city
          </span>
          <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
            Search the directory
            <ArrowRight
              className="size-4 text-primary transition-transform duration-200 group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5"
              aria-hidden="true"
            />
          </span>
        </Link>
      </Stagger>
    </Section>
  );
}

export function PopularCitiesSkeleton() {
  return (
    <Section overline="Browse by city" title="Scholars near you" align="start" rule>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div
            key={i}
            className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 sm:p-6"
          >
            <Skeleton className="size-11 rounded-lg" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-4 w-28" />
            </div>
            <Skeleton className="h-4 w-20" />
          </div>
        ))}
      </div>
    </Section>
  );
}
