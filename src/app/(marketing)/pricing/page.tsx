import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, EyeOff, HandCoins, ListOrdered } from 'lucide-react';

import { CtaBand } from '@/features/marketing/components/cta-band';
import { PageHeader, Prose } from '@/shared/layout/page-header';
import { Section, SectionHeading } from '@/shared/layout/section';
import { Stagger } from '@/shared/motion/stagger';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardIcon } from '@/shared/ui/card';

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
        title="Free, on both sides"
        description="Noor charges neither the family nor the scholar, and takes no commission on what is agreed between them."
      />

      <Section width="content">
        <Stagger
          as="ul"
          itemAs="li"
          gap={0.1}
          className="grid items-stretch gap-6 md:grid-cols-2"
          itemClassName="h-full"
        >
          {PLANS.map((plan) => (
            <Card
              key={plan.name}
              variant={plan.highlight ? 'raised' : 'elevated'}
              frame={plan.highlight ? 'gold' : 'none'}
              className="flex h-full flex-col"
            >
              <CardContent className="flex h-full flex-col p-8 sm:p-10">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <h2 className="font-display text-2xl leading-tight">{plan.name}</h2>
                    <p className="text-sm text-muted-foreground">{plan.audience}</p>
                  </div>
                  {plan.highlight && (
                    <Badge variant="gold" size="lg">
                      No commission
                    </Badge>
                  )}
                </div>

                <p className="mt-8 font-display text-6xl leading-none tracking-tight text-primary">
                  {plan.price}
                </p>
                <p className="mt-4 leading-relaxed text-subtle-foreground">{plan.tagline}</p>

                <ul className="mt-8 flex flex-1 flex-col gap-3.5 border-t border-border pt-8">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-3 text-sm text-subtle-foreground">
                      <span
                        aria-hidden="true"
                        className="mt-px grid size-5 shrink-0 place-items-center rounded-full bg-primary-subtle text-primary-subtle-foreground"
                      >
                        <Check className="size-3" />
                      </span>
                      {f}
                    </li>
                  ))}
                </ul>

                <Button
                  asChild
                  size="xl"
                  shape="pill"
                  variant={plan.highlight ? 'gold' : 'outline'}
                  className="mt-10"
                >
                  <Link href={plan.cta.href}>
                    {plan.cta.label} <ArrowRight data-icon="trailing" aria-hidden="true" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </Stagger>
      </Section>

      <Section tone="tint" spacing="md">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_1fr] lg:gap-16">
          <div className="flex flex-col gap-6">
            <SectionHeading
              overline="Sustainability"
              title="How will Noor sustain itself?"
              titleSize="compact"
              align="start"
            />
            <Prose className="mx-0">
              <p>
                An honest answer: we have not decided, and we would rather say so than invent a
                business model in a marketing page. What we have decided is what we will{' '}
                <strong>not</strong> do — we will not take a commission on a scholar’s earnings, we
                will not sell your data, and we will not let payment influence the order of search
                results.
              </p>
              <p>
                If featured placement is ever introduced, it will be labelled as such wherever it
                appears, and it will never displace a more relevant or better-verified scholar
                without saying so.
              </p>
            </Prose>
          </div>

          <ul className="flex flex-col gap-4 self-center">
            {COMMITMENTS.map((c) => (
              <li key={c.title} className="reveal-on-scroll">
                <Card variant="elevated">
                  <CardContent className="flex items-center gap-4 p-5">
                    <CardIcon>
                      <c.icon />
                    </CardIcon>
                    <div>
                      <h3 className="font-display text-lg leading-snug">{c.title}</h3>
                      <p className="text-sm text-muted-foreground">{c.body}</p>
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <CtaBand />
    </>
  );
}
