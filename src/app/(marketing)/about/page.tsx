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
import { ArabicAccent, Band, H2, Lede, WhiteCard } from '@/features/marketing/components/page-kit';
import { ArchPhoto } from '@/shared/islamic/arch-photo';
import { SanadBadge } from '@/shared/islamic/sanad-badge';
import { PageHeader } from '@/shared/layout/page-header';
import { Button } from '@/shared/ui/button';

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

/** Three principles, numbered in Fraunces gold — the spine of the page. */
const PRINCIPLES = [
  {
    title: 'Checked, not vouched for',
    body: 'We look at certificates and identity documents, and say exactly what we looked at. A badge is a record, never an endorsement.',
  },
  {
    title: 'Filters, never ranking',
    body: 'Maslak and madhhab let you find what your community follows. They are excluded from how results are ordered, and a test fails our build if that changes.',
  },
  {
    title: 'Private until accepted',
    body: 'Nobody sees a phone number or email until a scholar accepts an enquiry. You decide who gets through.',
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

      {/* The story, with one Madinah arch beside it. */}
      <Band>
        <div className="grid items-center gap-10 lg:grid-cols-[1.35fr_1fr] lg:gap-20">
          <div className="flex flex-col gap-6">
            <ArabicAccent>لماذا نور</ArabicAccent>
            <H2>Built to answer one quiet question</H2>
            <Lede>
              Finding a qualified Hafiz, Imam, Mufti or Qur’an teacher is still done through
              WhatsApp forwards, masjid noticeboards and word of mouth. That works until it doesn’t:
              a masjid committee scrambling three weeks before Ramadan, a parent who cannot find a
              female teacher for her daughter, a qualified scholar in a small town who is invisible
              to the cities that would pay him properly.
            </Lede>
            <Lede className="text-foreground">
              Every part of Noor is built to answer one question a visitor is quietly asking:{' '}
              <strong>can I trust this person with my masjid, my child, my nikah?</strong>
            </Lede>
          </div>
          <ArchPhoto
            src="/images/madinah-nabawi.jpg"
            alt="Masjid an-Nabawi in Madinah"
            className="mx-auto max-w-[22rem]"
            sizes="(min-width: 1024px) 352px, 90vw"
          />
        </div>
      </Band>

      <Band tone="tint">
        <div className="flex flex-col gap-10">
          <H2 className="max-w-[18ch]">Three principles we will not trade</H2>
          <ol className="grid gap-5 md:grid-cols-3">
            {PRINCIPLES.map((p, i) => (
              <li key={p.title}>
                <WhiteCard className="flex h-full flex-col gap-3">
                  <span aria-hidden="true" className="type-numeral text-6xl">
                    {i + 1}
                  </span>
                  <h3 className="font-display text-[26px] leading-tight font-medium tracking-[-0.01em] text-heading">
                    {p.title}
                  </h3>
                  <p className="text-subtle-foreground">{p.body}</p>
                </WhiteCard>
              </li>
            ))}
          </ol>
        </div>
      </Band>

      {/* Sanad — the verification ladder. */}
      <Band id="sanad">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <div className="flex flex-col gap-5 lg:sticky lg:top-28 lg:self-start">
            <H2>How Sanad verification works</H2>
            <Lede>
              <strong>Sanad</strong> (<span lang="ar">سند</span>) is the chain of transmission that
              authenticates a narration, and the word used for a certificate. We took the name
              seriously. A badge on Noor is not a logo we hand out — it is a record of what a person
              actually checked, and when.
            </Lede>
          </div>
          <ol className="flex flex-col gap-4">
            {tiers.map((tier, i) => {
              const Icon = TIER_ICONS[tier];
              return (
                <li key={tier}>
                  <WhiteCard className="flex items-start gap-5 p-5 sm:p-6">
                    <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary-subtle text-primary">
                      <Icon className="size-6" aria-hidden="true" />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="type-overline" data-tabular>
                          Level {i}
                        </span>
                        <SanadBadge level={tier} size="sm" />
                      </div>
                      <p className="text-subtle-foreground">{VERIFICATION_LEVELS[tier].explains}</p>
                    </div>
                  </WhiteCard>
                </li>
              );
            })}
          </ol>
        </div>
      </Band>

      {/* The limits — each a separate commitment. */}
      <Band tone="sunken">
        <div className="flex flex-col gap-10">
          <div className="flex flex-col gap-4">
            <H2 className="max-w-[20ch]">What we deliberately do not do</H2>
            <Lede>Being clear about our limits is part of being trustworthy. Noor does not:</Lede>
          </div>
          <ul className="grid gap-5 md:grid-cols-2">
            {LIMITS.map((l) => (
              <li key={l.title}>
                <WhiteCard className="flex h-full items-start gap-5">
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary-subtle text-primary">
                    <l.icon className="size-6" aria-hidden="true" />
                  </span>
                  <div className="flex flex-col gap-2">
                    <h3 className="font-display text-[22px] leading-tight font-medium text-heading">
                      {l.title}
                    </h3>
                    <p className="text-subtle-foreground">{l.body}</p>
                  </div>
                </WhiteCard>
              </li>
            ))}
          </ul>
        </div>
      </Band>

      {/* Safeguarding, with a door to the full policy. */}
      <Band>
        <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <div className="flex flex-col items-start gap-6">
            <H2>A serious responsibility, treated as one</H2>
            <Button asChild variant="outline">
              <Link href="/safeguarding">
                <ShieldCheck aria-hidden="true" />
                Read the safeguarding policy
                <ArrowRight data-icon="trailing" aria-hidden="true" />
              </Link>
            </Button>
          </div>
          <div className="flex flex-col gap-5 text-lg leading-[1.6] text-subtle-foreground">
            <p>
              A great deal of the work arranged here involves teaching children in their own homes.
              We treat that as the serious responsibility it is:
            </p>
            <ul className="flex list-disc flex-col gap-2 ps-6">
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
          </div>
        </div>
      </Band>

      <CtaBand />
    </>
  );
}
