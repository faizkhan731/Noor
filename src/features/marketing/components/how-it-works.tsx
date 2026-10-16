import {
  ClipboardCheck,
  FileCheck2,
  MessageSquareText,
  Search,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';

import { cn } from '@/lib/utils/cn';
import { Section } from '@/shared/layout/section';
import { Stagger } from '@/shared/motion/stagger';
import { Card, CardContent, CardIcon } from '@/shared/ui/card';

const SEEKER_STEPS = [
  {
    icon: Search,
    title: 'Search and filter',
    body: 'Filter by city, language, service, experience, whether they teach online, and whether they teach girls, boys or both. No account needed.',
  },
  {
    icon: MessageSquareText,
    title: 'Send an enquiry',
    body: 'Describe what you need and your budget. Their contact details stay private, and yours do too, until they accept.',
  },
  {
    icon: ClipboardCheck,
    title: 'Agree and begin',
    body: 'Once accepted, you both see each other’s details and can settle the terms directly. Afterwards you can leave a review.',
  },
];

const SCHOLAR_STEPS = [
  {
    icon: UserPlus,
    title: 'Build your profile',
    body: 'Titles, institutions, languages, services and rates. Around fifteen minutes on a phone, and you can stop and resume any time.',
  },
  {
    icon: FileCheck2,
    title: 'Submit for Sanad',
    body: 'Upload your certificates. A person at Noor checks them against the issuing institution — no automated guesswork.',
  },
  {
    icon: ShieldCheck,
    title: 'Receive enquiries',
    body: 'Verified profiles rank higher and are the only ones eligible for work involving children. You choose what you accept.',
  },
];

function StepList({ steps }: { steps: typeof SEEKER_STEPS }) {
  return (
    <div className="relative">
      {/* The thread that joins the three steps — a gold hairline running behind
          the icon row, md and up only. Zone 1: nothing reads off it. */}
      <div
        aria-hidden="true"
        data-decorative
        className="pointer-events-none absolute inset-x-[16%] top-[3.75rem] hidden h-px bg-[var(--ornament-gold-line)] md:block"
      />
      <Stagger
        as="ol"
        itemAs="li"
        gap={0.1}
        className="grid gap-6 md:grid-cols-3"
        itemClassName="h-full"
      >
        {steps.map((step, i) => (
          <Card key={step.title} variant="elevated" interactive="subtle" className="h-full">
            <CardContent className="flex h-full flex-col gap-5 p-7 sm:p-8">
              <div className="flex items-center justify-between gap-3">
                <CardIcon className="size-14 rounded-xl bg-surface ring-[var(--ornament-gold-line)] [&_svg]:size-6">
                  <step.icon className="text-primary" />
                </CardIcon>
                <span
                  aria-hidden="true"
                  className="font-display text-5xl leading-none text-accent-text tabular-nums"
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
              </div>
              <h3 className="type-h3">{step.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{step.body}</p>
            </CardContent>
          </Card>
        ))}
      </Stagger>
    </div>
  );
}

const tabBase =
  'cursor-pointer rounded-full px-5 py-2.5 text-sm font-medium transition-colors select-none sm:px-6';

/**
 * Audience switch built from a radio group, not a JS tab component.
 *
 * Radios give keyboard arrow-key navigation and screen-reader group semantics
 * for free, and the panels swap with `peer-checked` — so the whole thing works
 * before hydration and ships no JavaScript at all.
 */
export function HowItWorks() {
  return (
    <Section
      id="how-it-works"
      overline="How it works"
      title="Three steps, whichever side you are on"
      description="No account to browse, nothing to pay, and no number shared until both sides agree."
      rule="ornament"
    >
      {/*
        Styling keys off `group-has-[…:checked]` rather than `peer-checked`.
        `peer-*` compiles to the sibling combinator, so it only reaches elements
        that are actual siblings of the input — the labels sit inside the pill
        wrapper, which silently broke their selected state while the panels
        (real siblings) kept working. `:has()` on the group has no such
        constraint, so one mechanism now drives both.
      */}
      <fieldset className="group flex flex-col items-center">
        <legend className="sr-only">Show the steps for</legend>

        <input
          type="radio"
          name="how-it-works"
          id="hiw-seeker"
          defaultChecked
          className="sr-only"
        />
        <input type="radio" name="how-it-works" id="hiw-scholar" className="sr-only" />

        <div className="mb-12 inline-flex gap-1 rounded-full border border-border bg-surface-sunken p-1.5 shadow-xs">
          <label
            htmlFor="hiw-seeker"
            className={cn(
              tabBase,
              'text-subtle-foreground hover:text-foreground',
              'group-has-[#hiw-seeker:checked]:bg-primary group-has-[#hiw-seeker:checked]:text-primary-foreground group-has-[#hiw-seeker:checked]:shadow-sm',
              'group-has-[#hiw-seeker:focus-visible]:outline-2 group-has-[#hiw-seeker:focus-visible]:outline-offset-2 group-has-[#hiw-seeker:focus-visible]:outline-[var(--focus-ring)]',
            )}
          >
            I’m looking for a scholar
          </label>
          <label
            htmlFor="hiw-scholar"
            className={cn(
              tabBase,
              'text-subtle-foreground hover:text-foreground',
              'group-has-[#hiw-scholar:checked]:bg-primary group-has-[#hiw-scholar:checked]:text-primary-foreground group-has-[#hiw-scholar:checked]:shadow-sm',
              'group-has-[#hiw-scholar:focus-visible]:outline-2 group-has-[#hiw-scholar:focus-visible]:outline-offset-2 group-has-[#hiw-scholar:focus-visible]:outline-[var(--focus-ring)]',
            )}
          >
            I am a scholar
          </label>
        </div>

        <div className="hidden w-full group-has-[#hiw-seeker:checked]:block">
          <StepList steps={SEEKER_STEPS} />
        </div>
        <div className="hidden w-full group-has-[#hiw-scholar:checked]:block">
          <StepList steps={SCHOLAR_STEPS} />
        </div>
      </fieldset>
    </Section>
  );
}
