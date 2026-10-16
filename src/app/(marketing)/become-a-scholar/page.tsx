import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Clock,
  IndianRupee,
  MapPinned,
  ShieldCheck,
  X,
} from 'lucide-react';

import { CtaBand } from '@/features/marketing/components/cta-band';
import { PageHeader } from '@/shared/layout/page-header';
import { Section } from '@/shared/layout/section';
import { Stagger } from '@/shared/motion/stagger';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardIcon } from '@/shared/ui/card';

export const metadata: Metadata = {
  title: 'Become a scholar on Noor',
  description:
    'Build a verified profile in about fifteen minutes. Free, no commission, and you control what you accept.',
};

const BENEFITS = [
  {
    icon: MapPinned,
    title: 'Be found beyond your town',
    body: 'Families and masjid committees search by city, language and service. A small-town madrasa graduate becomes visible to the cities that are hiring.',
  },
  {
    icon: IndianRupee,
    title: 'Keep everything you earn',
    body: 'No commission, no listing fee, no charge for verification. You state your own rate and settle directly.',
  },
  {
    icon: BadgeCheck,
    title: 'Your certificates, checked properly',
    body: 'A person reviews your documents against the issuing institution. Verified profiles rank higher and are the only ones eligible for work involving children.',
  },
  {
    icon: ShieldCheck,
    title: 'Your number stays private',
    body: 'Nobody sees your phone or email until you accept an enquiry. You decide who gets through.',
  },
  {
    icon: Clock,
    title: 'You control your availability',
    body: 'Set the days and hours you actually teach, and block out travel or Ramadan. Unlist yourself entirely at any time, with one toggle and no approval.',
  },
];

const WILL_NOT_ASK = [
  'Your maslak or madhhab, unless you choose to state it. It is never used to rank you.',
  'Exclusivity. Work wherever else you like.',
  'A share of your earnings, now or later.',
];

export default function BecomeAScholarPage() {
  return (
    <>
      {/*
        The first in-content link must stay the sign-up CTA:
        `02-scholar-onboarding.spec.ts` follows `main a[href]` .first() and
        asserts it lands somewhere that can start the process.
      */}
      <PageHeader
        overline="For scholars"
        title="Be found by the people already looking for you"
        description="Around fifteen minutes on your phone. Free, including verification, with no cut taken from what you earn."
      >
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button asChild size="xl" shape="pill" variant="gold">
            <Link href="/signup?role=scholar">
              Create your free profile <ArrowRight data-icon="trailing" aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild size="xl" shape="pill" variant="outline">
            {/* Plain <a>, deliberately: a fragment through `next/link` poisons
                the router's cached URL for /about on Next 16.2.12, and the next
                link there appends its own hash (see `isHashHref`). */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- see above */}
            <a href="/about#sanad">How verification works</a>
          </Button>
        </div>
      </PageHeader>

      <Section overline="Why Noor" title="What you get" rule="ornament">
        <Stagger
          as="ul"
          itemAs="li"
          gap={0.07}
          className="grid gap-5 md:grid-cols-2 lg:grid-cols-6 lg:[&>li]:col-span-2 md:[&>li:last-child]:col-span-2 lg:[&>li:nth-child(-n+2)]:col-span-3"
          itemClassName="h-full"
        >
          {BENEFITS.map((b) => (
            <Card key={b.title} variant="elevated" interactive className="h-full">
              <CardContent className="flex h-full flex-col gap-5 p-7">
                <CardIcon>
                  <b.icon />
                </CardIcon>
                <div className="flex flex-col gap-2">
                  <h3 className="type-h3">{b.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{b.body}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </Stagger>
      </Section>

      {/* What we ask, and what we never will — side by side, so the second
          column is read as a promise rather than a footnote. */}
      <Section tone="tint" overline="Plainly" title="What we ask, and what we never will">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card variant="elevated" className="reveal-on-scroll">
            <CardContent className="flex h-full flex-col gap-5 p-7 sm:p-8">
              <div className="flex items-center gap-3">
                <CardIcon className="size-10 rounded-full">
                  <Check />
                </CardIcon>
                <h3 className="type-h3">What we will ask for</h3>
              </div>
              <p className="leading-relaxed text-subtle-foreground">
                Nothing you would not tell a masjid committee in a first conversation: your name and
                photograph, the titles you hold, where you studied and when, the languages you teach
                in, the services you offer and what you charge, and where you can work. Then your
                certificates, so we can verify them.
              </p>
              <p className="leading-relaxed text-subtle-foreground">
                You can publish before verification is complete — we will not hold your livelihood
                behind our review queue. Unverified profiles simply rank lower, are labelled
                clearly, and cannot list services involving children until the check is done.
              </p>
            </CardContent>
          </Card>

          <Card variant="elevated" frame="gold" className="reveal-on-scroll">
            <CardContent className="flex h-full flex-col gap-5 p-7 sm:p-8">
              <div className="flex items-center gap-3">
                <CardIcon className="size-10 rounded-full bg-[var(--accent-subtle)] text-[var(--accent-on-subtle)] ring-[var(--ornament-gold-line)]">
                  <X />
                </CardIcon>
                <h3 className="type-h3">What we will not ask for</h3>
              </div>
              <ul className="flex flex-col gap-4">
                {WILL_NOT_ASK.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-3 leading-relaxed text-subtle-foreground"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-2.5 size-1.5 shrink-0 rotate-45 bg-[var(--accent)]"
                    />
                    {item}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </Section>

      <CtaBand
        overline="Ready when you are"
        title={
          <>
            Fifteen minutes, <span className="text-gradient-gold">on your phone.</span>
          </>
        }
        description="Stop and resume whenever you like. Your profile can go live before verification finishes, labelled clearly, and moves up once the check is done."
        primary={{ label: 'Create your free profile', href: '/signup?role=scholar' }}
        secondary={{ label: 'Read the FAQ', href: '/faq' }}
      />
    </>
  );
}
