import Image from 'next/image';
import Link from 'next/link';

import { getFeaturedScholars } from '@/features/scholars/queries';
import type { ScholarSummary } from '@/features/scholars/types';
import { formatSalaryRange } from '@/lib/format/money';
import { SanadBadge } from '@/shared/islamic/sanad-badge';
import { Container } from '@/shared/layout/container';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

const HEADING =
  'font-display text-[30px] leading-[1.1] font-medium tracking-[-0.015em] text-balance text-heading sm:text-[44px]';

function TeacherCard({ scholar }: { scholar: ScholarSummary }) {
  const location = [scholar.cityName, scholar.stateName].filter(Boolean).join(', ');
  const rate = formatSalaryRange(
    scholar.salaryMinMinor,
    scholar.salaryMaxMinor,
    scholar.salaryCurrency,
    scholar.salaryPeriod,
  );

  return (
    <article className="flex h-full flex-col gap-[18px] rounded-[18px] border border-border bg-surface p-7">
      <div className="flex items-center gap-[18px]">
        <span
          aria-hidden="true"
          className="relative h-[102px] w-[84px] shrink-0 overflow-hidden bg-primary arch-pointed"
        >
          {scholar.avatarUrl ? (
            <Image src={scholar.avatarUrl} alt="" fill sizes="84px" className="object-cover" />
          ) : (
            <svg
              viewBox="0 0 100 120"
              preserveAspectRatio="xMidYMax slice"
              className="absolute inset-0 h-full w-full"
            >
              <circle cx="50" cy="52" r="19" fill="var(--color-gold-400)" />
              <path
                d="M12 120c0-27 17-42 38-42s38 15 38 42z"
                fill="var(--color-gold-400)"
                fillOpacity="0.85"
              />
            </svg>
          )}
        </span>
        <div className="min-w-0">
          <h3 className="font-display text-2xl leading-tight font-medium text-heading">
            {scholar.fullName}
          </h3>
          {location && <p className="text-base text-muted-foreground">{location}</p>}
        </div>
      </div>
      {scholar.headline && <p className="line-clamp-3 text-foreground">{scholar.headline}</p>}
      <SanadBadge
        level={scholar.verificationLevel}
        verifiedAt={scholar.verifiedAt}
        size="lg"
        className="self-start"
      />
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-[18px]">
        <p className="font-display text-xl text-heading">{rate ?? 'Rate on request'}</p>
        <Button asChild size="sm">
          <Link href={`/scholars/${scholar.slug}`} prefetch={false}>
            View
            <span className="sr-only"> profile of {scholar.fullName}</span>
          </Link>
        </Button>
      </div>
    </article>
  );
}

/**
 * Real scholars from the cached featured query, in the v3 card format.
 *
 * No section rather than an empty one: a heading promising "ready to hear from
 * you" above nothing damages the claim it makes. The hero search is the route
 * into the directory when there is nothing to feature.
 */
export async function FeaturedScholars() {
  const scholars = await getFeaturedScholars(3);
  if (scholars.length === 0) return null;

  return (
    <section className="pt-14 pb-20 sm:pb-24">
      <Container className="flex flex-col gap-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className={HEADING}>Teachers ready to hear from you</h2>
          <Button asChild variant="outline" size="sm" className="max-sm:w-full">
            <Link href="/scholars">See all teachers</Link>
          </Button>
        </div>
        <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {scholars.map((scholar) => (
            <li key={scholar.id}>
              <TeacherCard scholar={scholar} />
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

export function FeaturedScholarsSkeleton() {
  return (
    <section className="pt-14 pb-20 sm:pb-24" aria-hidden="true">
      <Container className="flex flex-col gap-10">
        <Skeleton className="h-12 w-full max-w-xl" />
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[22rem] rounded-[18px]" />
          ))}
        </div>
      </Container>
    </section>
  );
}
