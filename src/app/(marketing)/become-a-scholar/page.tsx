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

import { cn } from '@/lib/utils/cn';
import { CtaBand } from '@/features/marketing/components/cta-band';
import { ArabicAccent, Band, H2, WhiteCard } from '@/features/marketing/components/page-kit';
import { PageHeader } from '@/shared/layout/page-header';
import { Button } from '@/shared/ui/button';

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

const STEPS = [
  {
    title: 'Create your profile',
    body: 'Your name and photograph, the titles you hold, where you studied, the languages you teach in, your services and your rate. About fifteen minutes on your phone.',
  },
  {
    title: 'Send your certificates',
    body: 'A person at Noor reviews them against the issuing institution. You can publish before this is done; the profile is labelled until it is.',
  },
  {
    title: 'Answer enquiries',
    body: 'Families and masjids write to you inside Noor. Your phone and email stay private until you accept.',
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
          <Button asChild variant="gold" className="max-sm:w-full">
            <Link href="/signup?role=scholar">
              Create your free profile <ArrowRight data-icon="trailing" aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="outline" className="max-sm:w-full">
            {/* Plain <a>, deliberately: a fragment through `next/link` poisons
                the router's cached URL for /about on Next 16.2.12, and the next
                link there appends its own hash (see `isHashHref`). */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- see above */}
            <a href="/about#sanad">How verification works</a>
          </Button>
        </div>
      </PageHeader>

      <Band id="how-it-works">
        <div className="flex flex-col gap-10 sm:gap-12">
          <div className="flex items-end justify-between gap-6">
            <H2 className="max-w-[16ch]">Three steps to your first enquiry</H2>
            <ArabicAccent className="hidden sm:block">علم</ArabicAccent>
          </div>
          <ol className="grid md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li
                key={step.title}
                className={cn(
                  'flex flex-col gap-3 py-2',
                  i < STEPS.length - 1 &&
                    'border-b border-border-strong pb-8 md:border-e md:border-b-0 md:pe-9 md:pb-2',
                  i > 0 && 'max-md:pt-8 md:ps-9',
                )}
              >
                <span aria-hidden="true" className="type-numeral text-6xl">
                  {i + 1}
                </span>
                <h3 className="font-display text-[26px] leading-tight font-medium tracking-[-0.01em] text-heading">
                  {step.title}
                </h3>
                <p className="text-subtle-foreground">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </Band>

      <Band tone="tint">
        <div className="flex flex-col gap-10">
          <H2>What you get</H2>
          <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {BENEFITS.map((b) => (
              <li key={b.title}>
                <WhiteCard className="flex h-full flex-col gap-4">
                  <span className="grid size-12 place-items-center rounded-full bg-primary-subtle text-primary">
                    <b.icon className="size-6" aria-hidden="true" />
                  </span>
                  <h3 className="font-display text-[22px] leading-tight font-medium text-heading">
                    {b.title}
                  </h3>
                  <p className="text-subtle-foreground">{b.body}</p>
                </WhiteCard>
              </li>
            ))}
          </ul>
        </div>
      </Band>

      {/* What we ask, and what we never will — side by side, so the second
          column is read as a promise rather than a footnote. */}
      <Band>
        <div className="flex flex-col gap-10">
          <H2 className="max-w-[20ch]">What we ask, and what we never will</H2>
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <WhiteCard className="flex flex-col gap-5">
              <h3 className="flex items-center gap-3 font-display text-[22px] font-medium text-heading">
                <Check className="size-6 text-primary" aria-hidden="true" />
                What we will ask for
              </h3>
              <p className="text-subtle-foreground">
                Nothing you would not tell a masjid committee in a first conversation: your name and
                photograph, the titles you hold, where you studied and when, the languages you teach
                in, the services you offer and what you charge, and where you can work. Then your
                certificates, so we can verify them.
              </p>
              <p className="text-subtle-foreground">
                You can publish before verification is complete — we will not hold your livelihood
                behind our review queue. Unverified profiles simply rank lower, are labelled
                clearly, and cannot list services involving children until the check is done.
              </p>
            </WhiteCard>

            <WhiteCard className="flex flex-col gap-5">
              <h3 className="flex items-center gap-3 font-display text-[22px] font-medium text-heading">
                <X className="size-6 text-accent-text" aria-hidden="true" />
                What we will not ask for
              </h3>
              <ul className="flex flex-col divide-y divide-border">
                {WILL_NOT_ASK.map((item) => (
                  <li key={item} className="py-4 text-subtle-foreground first:pt-0 last:pb-0">
                    {item}
                  </li>
                ))}
              </ul>
            </WhiteCard>
          </div>
        </div>
      </Band>

      <CtaBand
        overline="Ready when you are"
        title={
          <>
            Fifteen minutes, <span className="text-accent-text">on your phone.</span>
          </>
        }
        description="Stop and resume whenever you like. Your profile can go live before verification finishes, labelled clearly, and moves up once the check is done."
        primary={{ label: 'Create your free profile', href: '/signup?role=scholar' }}
        secondary={{ label: 'Read the FAQ', href: '/faq' }}
      />
    </>
  );
}
