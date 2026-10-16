import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Ban,
  FileCheck2,
  HandCoins,
  Landmark,
  Scale,
  ShieldCheck,
  UserCheck,
  Wallet,
} from 'lucide-react';

import { VERIFICATION_LEVELS, type VerificationLevel } from '@/config/site';
import { CtaBand } from '@/features/marketing/components/cta-band';
import { SanadBadge } from '@/shared/islamic/sanad-badge';
import { PageHeader, Prose } from '@/shared/layout/page-header';
import { Section, SectionHeading } from '@/shared/layout/section';
import { Stagger } from '@/shared/motion/stagger';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardIcon } from '@/shared/ui/card';

export const metadata: Metadata = {
  title: 'About',
  description:
    'Noor is a verification and booking rail for Islamic religious services — what we check, what we deliberately do not, and why.',
};

const TIER_ICONS = {
  unverified: UserCheck,
  email_verified: UserCheck,
  id_verified: UserCheck,
  document_verified: FileCheck2,
  institution_endorsed: Landmark,
} as const;

/** The four limits, stated as plainly as the promises. */
const LIMITS = [
  {
    icon: Scale,
    title: 'Certify religious authority.',
    body: 'We check documents and identity. Whether someone is fit to lead your congregation or give you a ruling is your community’s judgement, not ours.',
  },
  {
    icon: Ban,
    title: 'Take a position on maslak or madhhab.',
    body: 'Scholars may state theirs so you can filter for what your community follows. Those fields are filters only — they are excluded from how results are ordered, and an automated test fails our build if they ever leak into the ranking.',
  },
  {
    icon: Wallet,
    title: 'Hold your money.',
    body: 'You pay the scholar directly. We record the amount you agreed so both sides have the same written record, and nothing more.',
  },
  {
    icon: HandCoins,
    title: 'Take a commission.',
    body: 'Scholars keep what they earn.',
  },
];

export default function AboutPage() {
  const tiers = Object.keys(VERIFICATION_LEVELS) as VerificationLevel[];

  return (
    <>
      <PageHeader
        overline="About"
        title="A trust layer, not a directory"
        description="Directories already exist. What has never existed is a way to check whether the person on the other end of the phone is who they say they are."
      />

      {/* Why — a two-column opening: the heading holds the left, the argument
          the right, so the page reads as an essay rather than a form. */}
      <Section spacing="md">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <SectionHeading
            overline="Why Noor exists"
            title="Built to answer one quiet question"
            titleSize="compact"
            align="start"
            className="lg:sticky lg:top-28 lg:self-start"
          />
          <Prose className="mx-0 text-lg">
            <p>
              Finding a qualified Hafiz, Imam, Mufti or Qur’an teacher is still done through
              WhatsApp forwards, masjid noticeboards and word of mouth. That works until it doesn’t:
              a masjid committee scrambling three weeks before Ramadan, a parent who cannot find a
              female teacher for her daughter, a qualified scholar in a small town who is invisible
              to the cities that would pay him properly.
            </p>
            <p>
              Every part of Noor is built to answer one question a visitor is quietly asking:{' '}
              <strong>can I trust this person with my masjid, my child, my nikah?</strong>
            </p>
          </Prose>
        </div>
      </Section>

      {/* Sanad — the verification ladder, on the tint. */}
      <Section
        id="sanad"
        tone="tint"
        overline="Sanad"
        title="How Sanad verification works"
        rule="ornament"
        className="scroll-mt-20"
      >
        <Prose className="mb-14 text-center">
          <p>
            <strong>Sanad</strong> (سند) is the chain of transmission that authenticates a
            narration, and the word used for a certificate. We took the name seriously. A badge on
            Noor is not a logo we hand out — it is a record of what a person actually checked, and
            when.
          </p>
        </Prose>

        <ol className="relative mx-auto flex max-w-3xl flex-col gap-4">
          {/* The ladder's rail: a gold hairline joining the rungs. Zone 1. */}
          <span
            aria-hidden="true"
            data-decorative
            className="pointer-events-none absolute start-[3rem] top-8 bottom-8 hidden w-px bg-[var(--ornament-gold-line)] sm:block"
          />
          {tiers.map((tier, i) => {
            const Icon = TIER_ICONS[tier];
            return (
              <li key={tier} className="relative reveal-on-scroll">
                <Card variant="elevated" interactive="subtle">
                  <CardContent className="flex items-start gap-5 p-5 sm:p-6">
                    <CardIcon className="size-12 rounded-full bg-surface ring-[var(--ornament-gold-line)]">
                      <Icon className="text-primary" />
                    </CardIcon>
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="type-overline" data-tabular>
                          Level {i}
                        </span>
                        <SanadBadge level={tier} size="sm" />
                      </div>
                      <p className="text-sm leading-relaxed text-subtle-foreground">
                        {VERIFICATION_LEVELS[tier].explains}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ol>
      </Section>

      {/* The limits — as cards, because each is a separate commitment. */}
      <Section
        overline="Our limits"
        title="What we deliberately do not do"
        description="Being clear about our limits is part of being trustworthy. Noor does not:"
        rule
      >
        <Stagger
          as="ul"
          itemAs="li"
          gap={0.08}
          className="grid gap-5 md:grid-cols-2"
          itemClassName="h-full"
        >
          {LIMITS.map((l) => (
            <Card key={l.title} variant="elevated" className="h-full">
              <CardContent className="flex h-full items-start gap-5 p-6 sm:p-7">
                <CardIcon>
                  <l.icon />
                </CardIcon>
                <div className="flex flex-col gap-2">
                  <h3 className="type-h3">{l.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{l.body}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </Stagger>
      </Section>

      {/* Safeguarding — on the sunken ground, with a door to the full policy. */}
      <Section tone="sunken" spacing="md">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <div className="flex flex-col items-start gap-6">
            <SectionHeading
              overline="Safeguarding"
              title="A serious responsibility, treated as one"
              titleSize="compact"
              align="start"
            />
            <Button asChild variant="outline" shape="pill">
              <Link href="/safeguarding">
                <ShieldCheck aria-hidden="true" />
                Read the safeguarding policy
                <ArrowRight data-icon="trailing" aria-hidden="true" />
              </Link>
            </Button>
          </div>
          <Prose className="mx-0">
            <p>
              A great deal of the work arranged here involves teaching children in their own homes.
              We treat that as the serious responsibility it is:
            </p>
            <ul>
              <li>
                Any service involving minors requires document verification before it can be listed
                at all.
              </li>
              <li>
                Every scholar states plainly whether they teach girls, boys or both. It is a
                headline filter, never inferred.
              </li>
              <li>
                Contact details stay private until both sides agree, so nobody’s number is scraped
                or cold-called.
              </li>
              <li>
                Reports involving a child go to a restricted queue that general moderators cannot
                see.
              </li>
            </ul>
            <p>
              None of this makes a platform a substitute for a parent’s own judgement, and we will
              never pretend otherwise. It removes the obvious failures, and it makes the rest
              visible.
            </p>
          </Prose>
        </div>
      </Section>

      <CtaBand />
    </>
  );
}
