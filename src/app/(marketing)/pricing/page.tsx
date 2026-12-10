import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, EyeOff, HandCoins, ListOrdered } from 'lucide-react';

import { CtaBand } from '@/features/marketing/components/cta-band';
import { Band, H2, WhiteCard } from '@/features/marketing/components/page-kit';
import { cn } from '@/lib/utils/cn';
import { PageHeader } from '@/shared/layout/page-header';
import { Button } from '@/shared/ui/button';

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'Noor is free for the community and free for scholars. No commission on what you earn.',
};

const PLANS = [
  {
    name: 'For the community',
    audience: 'Families, students and masjid committees',
    price: 'Free',
    tagline: 'Everything you need to find and engage a scholar.',
    features: [
      'Search and filter without an account',
      'View full profiles and reviews',
      'Send enquiries and book',
      'Bookmarks and saved searches',
      'Leave reviews after a completed engagement',
    ],
    cta: { label: 'Browse scholars', href: '/scholars' },
    highlight: false,
  },
  {
    name: 'For scholars',
    audience: 'Hafiz, Qari, Alim, Mufti and Imams',
    price: 'Free',
    tagline: 'Including verification. We take no cut of your earnings.',
    features: [
      'Full profile with services, rates and availability',
      'Sanad document verification at no cost',
      'Unlimited enquiries and messaging',
      'Reviews and response statistics',
      'Unlist yourself at any time, instantly',
    ],
    cta: { label: 'Create your profile', href: '/become-a-scholar' },
    highlight: true,
  },
];

/** The three things the prose below rules out, pulled forward as commitments. */
const COMMITMENTS = [
  { icon: HandCoins, title: 'No commission', body: 'Never a cut of a scholar’s earnings.' },
  { icon: EyeOff, title: 'No data sales', body: 'Your data is not for sale, to anyone.' },
  {
    icon: ListOrdered,
    title: 'No paid ranking',
    body: 'Payment will never influence the order of search results.',
  },
];

export default function PricingPage() {
  return (
    <>
      <PageHeader
        overline="Pricing"
        title="Free for families, free for scholars"
        description="Noor charges neither the family nor the scholar, and takes no commission on what is agreed between them."
      />

      <Band width="content">
        {/* One card, two halves: the price is the same on both sides, so it is
            one object rather than two competing plans. */}
        <div className="grid overflow-hidden rounded-[18px] border border-border bg-surface md:grid-cols-2">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={cn(
                'flex flex-col gap-6 p-8 sm:p-10',
                plan.highlight ? 'border-t border-border bg-tint md:border-s md:border-t-0' : '',
              )}
            >
              <div className="flex flex-col gap-1">
                <h2 className="font-display text-[26px] leading-tight font-medium text-heading">
                  {plan.name}
                </h2>
                <p className="text-muted-foreground">{plan.audience}</p>
              </div>
              <p className="type-numeral text-7xl">{plan.price}</p>
              <p className="text-lg text-subtle-foreground">{plan.tagline}</p>
              <ul className="flex flex-1 flex-col gap-3.5 border-t border-border-strong pt-6">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-3 text-lg text-subtle-foreground">
                    <Check className="mt-1.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                    {f}
                  </li>
                ))}
              </ul>
              <Button
                asChild
                variant={plan.highlight ? 'primary' : 'outline'}
                className="max-sm:w-full"
              >
                <Link href={plan.cta.href}>
                  {plan.cta.label} <ArrowRight data-icon="trailing" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          ))}
        </div>
      </Band>

      <Band tone="tint">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_1fr] lg:gap-16">
          <div className="flex flex-col gap-6">
            <H2>How will Noor sustain itself?</H2>
            <div className="flex max-w-[40rem] flex-col gap-5 text-lg leading-[1.6] text-subtle-foreground">
              <p>
                An honest answer: we have not decided, and we would rather say so than invent a
                business model in a marketing page. What we have decided is what we will{' '}
                <strong className="text-foreground">not</strong> do — we will not take a commission
                on a scholar’s earnings, we will not sell your data, and we will not let payment
                influence the order of search results.
              </p>
              <p>
                If featured placement is ever introduced, it will be labelled as such wherever it
                appears, and it will never displace a more relevant or better-verified scholar
                without saying so.
              </p>
            </div>
          </div>

          <ul className="flex flex-col gap-4 self-center">
            {COMMITMENTS.map((c) => (
              <li key={c.title}>
                <WhiteCard className="flex items-center gap-4 p-5 sm:p-5">
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary-subtle text-primary">
                    <c.icon className="size-6" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display text-xl leading-snug text-heading">{c.title}</h3>
                    <p className="text-muted-foreground">{c.body}</p>
                  </div>
                </WhiteCard>
              </li>
            ))}
          </ul>
        </div>
      </Band>

      <CtaBand />
    </>
  );
}
