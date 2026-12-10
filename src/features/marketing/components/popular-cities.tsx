import Link from 'next/link';
import { ArrowRight, ArrowUpRight, MapPin } from 'lucide-react';

import { getPopularCities } from '@/features/scholars/queries';
import { Band, H2, Lede } from './page-kit';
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
    <Band id="cities" className="pt-6 sm:pt-10">
      <div className="flex flex-col gap-10">
        <div className="flex flex-col gap-4">
          <H2>Scholars near you</H2>
          <Lede>
            Each city has its own page, so you can share a link to exactly what you searched for.
          </Lede>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {cities.map((city) => (
            <li key={city.id}>
              <Link
                href={`/${city.countrySlug}/${city.stateSlug}/${city.slug}`}
                className="group relative flex h-full min-h-44 flex-col gap-4 rounded-[18px] border border-border bg-surface p-5 transition-[border-color,box-shadow] duration-200 hover:border-primary hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] sm:p-6"
              >
                <span className="flex items-start justify-between gap-3">
                  <span
                    aria-hidden="true"
                    className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-subtle text-primary"
                  >
                    <MapPin className="size-5" />
                  </span>
                  <ArrowUpRight
                    aria-hidden="true"
                    className="size-5 text-muted-foreground transition-colors group-hover:text-primary"
                  />
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="font-display text-2xl leading-tight font-medium text-heading">
                    {city.name}
                  </span>
                  <span className="text-muted-foreground">{city.stateName}</span>
                </span>
                <span className="mt-auto flex items-center gap-2 border-t border-border pt-3">
                  <span className="type-numeral text-xl" data-tabular>
                    {city.scholarCount}
                  </span>
                  <span className="text-muted-foreground">
                    {city.scholarCount === 1 ? 'scholar' : 'scholars'}
                  </span>
                </span>
              </Link>
            </li>
          ))}
          {/* The closing tile: every other city, through the directory itself. */}
          <li>
            <Link
              href="/scholars"
              className="group relative flex h-full min-h-44 flex-col justify-between gap-4 rounded-[18px] border border-border-strong bg-tint p-5 transition-shadow duration-200 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] sm:p-6"
            >
              <span className="font-display text-2xl leading-tight font-medium text-heading">
                Every other city
              </span>
              <span className="flex items-center gap-2 text-lg font-semibold text-primary">
                Search the directory
                <ArrowRight
                  className="size-5 transition-transform duration-200 group-hover:translate-x-0.5 rtl:-scale-x-100"
                  aria-hidden="true"
                />
              </span>
            </Link>
          </li>
        </ul>
      </div>
    </Band>
  );
}

export function PopularCitiesSkeleton() {
  return (
    <Band className="pt-6 sm:pt-10">
      <div className="flex flex-col gap-10">
        <H2>Scholars near you</H2>
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {Array.from({ length: 9 }, (_, i) => (
            <div
              key={i}
              className="flex min-h-44 flex-col gap-4 rounded-[18px] border border-border bg-surface p-5 sm:p-6"
            >
              <Skeleton className="size-11 rounded-full" />
              <div className="flex flex-col gap-2">
                <Skeleton className="h-6 w-24" />
                <Skeleton className="h-4 w-28" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Band>
  );
}
