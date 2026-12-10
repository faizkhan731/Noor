import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Globe, MapPin, Search } from 'lucide-react';

import type { VerificationLevel } from '@/config/site';
import { getInitials } from '@/lib/format/name';
import { SanadBadge } from '@/shared/islamic/sanad-badge';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { StarRating } from '@/shared/ui/star-rating';
import type { AlternativeScholar } from '../alternatives-rank';

/**
 * "Other scholars who could help" — the compact cards on a seeker's declined,
 * expired or long-unanswered enquiry (docs/03 UF-1, UF-3).
 *
 * Compact on purpose: the seeker is on a page about *their* enquiry, and the
 * job here is a next step, not a second search page. The full search, already
 * filtered to the same need, is one link away.
 *
 * No ornament (Zone 3: card metadata) and no `overflow-hidden` on the Card, which
 * would clip the stretched link's focus outline (WCAG 2.4.11).
 */
export function AlternativeScholars({
  scholars,
  browseHref,
  serviceName,
}: {
  scholars: AlternativeScholar[];
  browseHref: string;
  serviceName: string;
}) {
  if (scholars.length === 0) {
    return (
      <Card variant="flat" className="flex flex-wrap items-center justify-between gap-4 p-5">
        <p className="max-w-prose text-base leading-relaxed text-muted-foreground">
          We could not find another listed scholar for {serviceName} who matches this enquiry right
          now. The full search may still turn someone up — new scholars join every week.
        </p>
        <Button asChild variant="neutral" size="sm">
          <Link href={browseHref}>
            <Search aria-hidden="true" />
            Search scholars
          </Link>
        </Button>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {scholars.map((s) => (
          <li key={s.id} className="h-full">
            <AlternativeCard scholar={s} />
          </li>
        ))}
      </ul>
      <div>
        <Button asChild variant="ghost" size="sm" className="-ms-3">
          <Link href={browseHref}>
            See everyone who offers {serviceName}
            <ArrowRight data-icon="trailing" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </div>
  );
}

function AlternativeCard({ scholar }: { scholar: AlternativeScholar }) {
  const where = scholar.teachesOffline && scholar.cityName ? scholar.cityName : null;
  const ModeIcon = where ? MapPin : Globe;
  const modeLabel = [where, scholar.teachesOnline ? 'Online' : null].filter(Boolean).join(' · ');

  return (
    <Card
      variant="elevated"
      interactive="subtle"
      frame="hover"
      className="flex h-full flex-col gap-3 p-5"
    >
      <div className="flex items-start gap-3">
        <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-subtle text-base font-semibold text-primary-subtle-foreground ring-1 ring-border">
          {scholar.avatarUrl ? (
            <Image src={scholar.avatarUrl} alt="" fill sizes="48px" className="object-cover" />
          ) : (
            <span aria-hidden="true">{getInitials(scholar.fullName)}</span>
          )}
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="font-display text-lg leading-snug">
            {/* Stretched: the whole card is the link, with one accessible name. */}
            <Link
              href={`/scholars/${scholar.slug}`}
              className="after:absolute after:inset-0 after:content-['']"
            >
              {scholar.fullName}
            </Link>
          </h3>
          {modeLabel && (
            <p className="flex items-center gap-1 text-base text-muted-foreground">
              <ModeIcon className="size-3.5 shrink-0" aria-hidden="true" />
              {modeLabel}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SanadBadge
          level={scholar.verificationLevel as VerificationLevel}
          verifiedAt={scholar.verifiedAt}
          size="sm"
        />
        {scholar.ratingCount > 0 && (
          <span className="flex items-center gap-1 text-sm text-muted-foreground">
            <StarRating value={scholar.ratingAvg} starClassName="size-3" />
            <span>
              {scholar.ratingAvg.toFixed(1)} ({scholar.ratingCount})
            </span>
          </span>
        )}
      </div>

      {scholar.headline && (
        <p className="line-clamp-2 text-base leading-relaxed text-subtle-foreground">
          {scholar.headline}
        </p>
      )}
    </Card>
  );
}

/** Occupies the grid's space, so the boundary is visible while it resolves. */
export function AlternativeScholarsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-40 w-full rounded-xl" />
      ))}
    </div>
  );
}
