import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { MapPin, Search } from 'lucide-react';

import { listCities } from '@/features/admin/queries';
import { CityRow, NewCity } from '@/features/search/components/city-editor';
import { getCatalogue } from '@/features/search/queries';
import { requireStaff } from '@/lib/auth/guards';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Input, Label } from '@/shared/ui/field';
import { Skeleton } from '@/shared/ui/skeleton';

import {
  CardStackSkeleton,
  EmptyState,
  StackItem,
  Toolbar,
} from '../../../(dashboard)/_components/work-surface';

export const metadata: Metadata = {
  title: 'Cities',
  robots: { index: false, follow: false },
};

/**
 * The city tree (docs/10 §3 "toggle active cities, seed data").
 *
 * The last console surface J3 lists. Before migration 0038 `cities` was
 * service-role-only, so every city on the platform came from `supabase/seed.sql` and
 * a missed one could be added only by writing a migration.
 *
 * This page is not a CRUD screen over a reference table. Since M10 each active city
 * **is** a set of public pages: `/[country]/[state]/[city]`, one
 * `/[country]/[state]/[city]/[category]` leaf per title and service with inventory,
 * a sitemap entry for each, and a place in the interlinking mesh every other city
 * page renders. So the copy here talks about pages rather than rows, and the two
 * facts an administrator needs — is it live, does it have coordinates — are on the
 * card rather than behind an edit form.
 *
 * `requireStaff()`, not `requireAdmin()`, and the difference is deliberate: a
 * moderator may read this (`cities_staff_read`) because a report can name a city
 * page, while the write is `is_admin()` and is refused by RLS rather than by this
 * guard. Same arrangement as `/admin/testimonials`.
 */
export default function AdminCitiesPage(props: PageProps<'/admin/cities'>) {
  return (
    <>
      <DashboardHeader
        overline="Manage"
        title="Cities"
        description="Every city Noor has a page for. Adding one creates a public landing page immediately; it joins the sitemap once a teacher is listed there, because submitting an empty page teaches a crawler to expect thin content. Taking a city off the site removes the page and changes nothing else."
      >
        <Suspense fallback={<Skeleton className="h-9 w-32" />}>
          <NewCityButton />
        </Suspense>
      </DashboardHeader>
      <Suspense fallback={<ListSkeleton />}>
        <List searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

/**
 * Behind its own boundary because it must not render for a moderator, and knowing
 * the role means reading cookies. Same shape as the testimonials page.
 */
async function NewCityButton() {
  const ctx = await requireStaff('/admin/cities');
  if (ctx.role !== 'admin') return null;
  const { states } = await getCatalogue();
  return <NewCity states={states} />;
}

async function List({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireStaff('/admin/cities');

  const params = await searchParams;
  const raw = Array.isArray(params.q) ? params.q[0] : params.q;
  const search = raw?.trim() || undefined;

  const [cities, { states }] = await Promise.all([listCities(search), getCatalogue()]);

  const live = cities.filter((c) => c.isActive).length;
  const withoutCoordinates = cities.filter((c) => c.lat === null || c.lng === null).length;
  const empty = cities.filter((c) => c.isActive && c.scholarCount === 0).length;

  return (
    <div className="flex flex-col gap-6">
      {/* A GET form, so a filtered view is a URL somebody can paste into a support
          thread — and so it works with JavaScript unavailable. */}
      <Toolbar>
        <form action="/admin/cities" className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="city-q">Find a city</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="city-q"
                name="q"
                defaultValue={search ?? ''}
                placeholder="Lucknow"
                className="h-10 w-56 ps-10 text-sm"
              />
            </div>
          </div>
          <Button type="submit" variant="neutral" size="sm" className="h-10">
            Search
          </Button>
          {search && (
            <Button asChild variant="ghost" size="sm" className="h-10">
              <ClearSearchLink>Clear</ClearSearchLink>
            </Button>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Badge size="lg" variant={live > 0 ? 'success' : 'warning'} dot>
            {live} live
          </Badge>
          <span>{cities.length - live} off the site</span>
          {withoutCoordinates > 0 && <span>· {withoutCoordinates} without coordinates</span>}
          {empty > 0 && <span>· {empty} live with no scholars</span>}
        </div>
      </Toolbar>

      {ctx.role === 'moderator' && (
        <p className="max-w-prose text-sm text-muted-foreground">
          Editing cities is admin-only. The database enforces it — the write policies on{' '}
          <code className="font-mono">cities</code> are{' '}
          <code className="font-mono">is_admin()</code>, so the controls are hidden here{' '}
          <em>and</em> a write would be refused if they were not.
        </p>
      )}

      {cities.length === 0 ? (
        <Empty canEdit={ctx.role === 'admin'} search={search} states={states} />
      ) : (
        <ul className="flex flex-col gap-3">
          {cities.map((city, i) => (
            <StackItem key={city.id} index={i}>
              {ctx.role === 'admin' ? (
                <CityRow city={city} states={states} />
              ) : (
                <ReadOnlyCity city={city} />
              )}
            </StackItem>
          ))}
        </ul>
      )}

      <p className="max-w-prose text-sm text-muted-foreground">
        A city is never deleted. Scholar, request and booking records all point at it, so removing
        the row would silently un-locate everyone in it; taking a city off the site removes its
        pages and its sitemap entry while every reference survives, and it is reversible. Changes
        invalidate the city caches in the same request, so a page reflects an edit on the next load
        rather than eventually.
      </p>
    </div>
  );
}

/**
 * Clearing the search is a document navigation, not a `<Link>`.
 *
 * Same treatment and the same reason as `/admin/audit`'s `ClearFiltersLink`: a
 * same-route, query-stripping transition into a long list is the shape that measured
 * 0/4 commits there, and this list is longer still (up to 1000 rows). Applying the
 * search is already a native GET form submission, so clearing it being a full
 * navigation is consistent rather than a regression, and it works with JavaScript
 * unavailable. A router that is not involved cannot swallow it — ADR-005. Kept
 * narrow: every other link in the console stays a `<Link>`.
 */
function ClearSearchLink({ children }: { children: React.ReactNode }) {
  // eslint-disable-next-line @next/next/no-html-link-for-pages
  return <a href="/admin/cities">{children}</a>;
}

/** What a moderator sees: the same facts, no controls. */
function ReadOnlyCity({
  city,
}: {
  city: {
    name: string;
    slug: string;
    stateName: string;
    scholarCount: number;
    isActive: boolean;
    lat: number | null;
    path: string | null;
  };
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {/* h2 for the same reason as `CityRow` — h1 → h3 skips a level. */}
          <h2 className="text-base font-medium">{city.name}</h2>
          <span className="text-sm text-muted-foreground">{city.stateName}</span>
          <span className="font-mono text-sm text-muted-foreground">/{city.slug}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge size="lg" variant={city.isActive ? 'success' : 'neutral'}>
            {city.isActive ? 'live' : 'off the site'}
          </Badge>
          <Badge size="lg" variant={city.scholarCount > 0 ? 'primary' : 'outline'}>
            {city.scholarCount} {city.scholarCount === 1 ? 'scholar' : 'scholars'}
          </Badge>
          {city.lat === null && (
            <Badge size="lg" variant="warning">
              no coordinates
            </Badge>
          )}
          {city.path && (
            <a
              href={city.path}
              target="_blank"
              rel="noreferrer"
              className="ms-auto text-sm text-primary underline underline-offset-4"
            >
              View the public page
              <span className="sr-only"> for {city.name} (opens in a new tab)</span>
            </a>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function Empty({
  canEdit,
  search,
  states,
}: {
  canEdit: boolean;
  search?: string;
  states: readonly { id: number; name: string; slug: string }[];
}) {
  return (
    <EmptyState
      icon={<MapPin />}
      title={search ? `Nothing matches “${search}”` : 'No cities yet'}
      actions={
        <>
          {canEdit && <NewCity states={states} />}
          {search ? (
            <Button asChild variant="neutral">
              <ClearSearchLink>Show every city</ClearSearchLink>
            </Button>
          ) : (
            <Button asChild variant="neutral">
              <Link href="/admin/scholars" prefetch={false}>
                See where the teachers are
              </Link>
            </Button>
          )}
        </>
      }
    >
      {search
        ? 'Search matches the name and the address. A city that is off the site still appears here, so an empty result means the row does not exist.'
        : 'Without a city there is no landing page for anyone to find, and the whole city tree is empty. Depth in three cities beats a thin presence in thirty.'}
    </EmptyState>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-24 w-full rounded-xl" />
      <CardStackSkeleton cards={4} />
    </div>
  );
}
