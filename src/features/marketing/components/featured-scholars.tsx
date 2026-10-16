import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

import { ScholarCard, ScholarCardSkeleton } from '@/features/scholars/components/scholar-card';
import { getFeaturedScholars } from '@/features/scholars/queries';
import { Section } from '@/shared/layout/section';
import { Stagger } from '@/shared/motion/stagger';
import { Button } from '@/shared/ui/button';

/**
 * Horizontal rail on small screens, grid from lg.
 *
 * The rail is CSS scroll-snap, not a JS carousel: every card stays in the DOM
 * and in the tab order, so keyboard users simply tab through and the browser
 * scrolls the focused card into view. A JS carousel would have to reimplement
 * all of that, badly.
 */
export async function FeaturedScholars() {
  const scholars = await getFeaturedScholars(6);

  /*
    No section rather than an empty one — the same choice `Testimonials` now makes.

    This is deliberately *not* the B8 illustrated empty state. B8 is about product
    surfaces a signed-in person navigated to on purpose, where "nothing here yet" plus
    a next action is the right answer. A marketing section is different: the visitor
    did not ask for it, and a heading promising "Verified, and ready to hear from you"
    above nothing damages the claim it exists to make. The hero search is the route
    into the directory when there is no inventory to feature.
  */
  if (scholars.length === 0) return null;

  return (
    <Section
      tone="tint"
      overline="Featured scholars"
      title="Verified, and ready to hear from you"
      description="Every profile here has had its certificates checked by a person at Noor."
      align="start"
      rule
      action={
        <Button asChild variant="outline" shape="pill">
          <Link href="/scholars">
            View all scholars <ArrowRight data-icon="trailing" aria-hidden="true" />
          </Link>
        </Button>
      }
    >
      <Stagger
        as="ul"
        itemAs="li"
        gap={0.08}
        itemClassName="snap-start [&>*]:h-full"
        className={[
          'grid auto-cols-[minmax(19rem,85%)] grid-flow-col gap-6 overflow-x-auto pt-2 pb-6',
          'snap-x snap-mandatory scroll-px-5 [scrollbar-width:thin] sm:scroll-px-8 lg:scroll-px-0',
          'sm:auto-cols-[minmax(20rem,45%)]',
          'lg:grid-flow-row lg:grid-cols-3 lg:overflow-visible lg:pb-0',
          // Let the rail bleed to the viewport edge on mobile. Negative *margin*
          // on a scroller, cancelled by its own padding — the document never
          // widens (08-site-health asserts it at 412px).
          '-mx-5 px-5 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0',
        ].join(' ')}
      >
        {scholars.map((scholar, i) => (
          <ScholarCard key={scholar.id} scholar={scholar} priority={i < 3} />
        ))}
      </Stagger>
    </Section>
  );
}

export function FeaturedScholarsSkeleton() {
  return (
    <Section
      tone="tint"
      overline="Featured scholars"
      title="Verified, and ready to hear from you"
      description="Every profile here has had its certificates checked by a person at Noor."
      align="start"
      rule
    >
      <div className="grid gap-6 pt-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <ScholarCardSkeleton key={i} className={i > 0 ? 'hidden lg:flex' : undefined} />
        ))}
      </div>
    </Section>
  );
}
