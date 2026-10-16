import { BadgeCheck, Languages, MapPinned, Sparkles, Star } from 'lucide-react';
import type { ReactNode } from 'react';

import { getPlatformStats } from '@/features/scholars/queries';
import { Container } from '@/shared/layout/container';
import { CountUp } from '@/shared/motion/count-up';
import { Skeleton } from '@/shared/ui/skeleton';

/**
 * The statistics panel rises over the hero's lower edge.
 *
 * A negative *margin* on a content panel, not a negative inset on ornament —
 * the panel is in flow, it never widens the document, and the hero leaves
 * enough bottom padding for it. Its own z-index keeps it above the hero's
 * border without either element clipping the other.
 */
function Panel({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <section aria-label={label} className="relative z-10 -mt-24 sm:-mt-28">
      <Container>
        <div className="mx-auto max-w-5xl rounded-2xl border border-border bg-surface p-2 shadow-xl">
          {children}
        </div>
      </Container>
    </section>
  );
}

export async function TrustStrip() {
  const stats = await getPlatformStats();

  const items = [
    {
      icon: BadgeCheck,
      label: 'Verified scholars',
      to: stats.verifiedScholars,
      decimals: 0,
      suffix: '',
    },
    { icon: MapPinned, label: 'Cities covered', to: stats.cities, decimals: 0, suffix: '' },
    { icon: Sparkles, label: 'Services offered', to: stats.services, decimals: 0, suffix: '' },
    // A brand-new platform has no reviews, and rendering "0.0★ Average rating"
    // reads as "every scholar here is rated zero" — actively worse than saying
    // nothing. Until there is something to average, show a fact we actually
    // have. Inventing a flattering placeholder is not an option.
    stats.ratedScholars > 0
      ? { icon: Star, label: 'Average rating', to: stats.averageRating, decimals: 1, suffix: '★' }
      : {
          icon: Languages,
          label: 'Languages spoken',
          to: stats.languages,
          decimals: 0,
          suffix: '',
        },
  ];

  return (
    <Panel label="Platform statistics">
      <dl className="grid grid-cols-2 sm:grid-cols-4">
        {items.map((item, i) => (
          /*
            `dt` before `dd` in the source, with the visual order reversed in CSS.

            HTML requires the term to precede its description within a group; this
            once rendered `dd` first, which read correctly to a sighted user and
            wrong to anything walking the list. `flex-col-reverse` puts the number
            on top without touching the DOM order.
          */
          <div
            key={item.label}
            className={[
              'flex flex-col-reverse items-center gap-1.5 px-3 py-6 text-center sm:py-8',
              // Hairline dividers between cells: vertical between columns, and on
              // the 2×2 phone grid a horizontal one between the rows.
              i % 2 === 1 ? 'border-s border-border' : '',
              i >= 2 ? 'border-t border-border sm:border-t-0' : '',
              i === 2 ? 'sm:border-s' : '',
            ].join(' ')}
          >
            <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <item.icon className="size-3.5 text-accent-text" aria-hidden="true" />
              {item.label}
            </dt>
            <dd className="font-display text-4xl tracking-tight text-primary sm:text-5xl">
              <CountUp to={item.to} decimals={item.decimals} suffix={item.suffix} />
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

export function TrustStripSkeleton() {
  return (
    <Panel>
      <div className="grid grid-cols-2 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col items-center gap-2.5 px-3 py-6 sm:py-8">
            <Skeleton className="h-10 w-20 sm:h-12" />
            <Skeleton className="h-4 w-28" />
          </div>
        ))}
      </div>
    </Panel>
  );
}
