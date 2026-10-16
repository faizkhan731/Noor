import Link from 'next/link';
import { ArrowRight, MessageCircleQuestion, Plus } from 'lucide-react';

import { cn } from '@/lib/utils/cn';
import { Section, SectionHeading } from '@/shared/layout/section';
import { Button } from '@/shared/ui/button';
import { FAQS } from '../faq-data';

/**
 * The open/close motion, in CSS on the platform's own accordion.
 *
 * `::details-content` is the box a `<details>` hides its body in; with
 * `interpolate-size: allow-keywords` its height can transition to and from
 * `auto`, and `transition-behavior: allow-discrete` lets `content-visibility`
 * flip at the right end of the transition. Durations and easing are the motion
 * tokens. Browsers without `::details-content` simply open instantly, exactly as
 * before, and reduced motion turns the transition off.
 */
const SMOOTH = cn(
  '[interpolate-size:allow-keywords]',
  '[&::details-content]:h-0 [&::details-content]:overflow-hidden',
  '[&::details-content]:[transition-behavior:allow-discrete]',
  '[&::details-content]:transition-[height,content-visibility]',
  '[&::details-content]:duration-[var(--duration-base)] [&::details-content]:ease-[var(--ease-out-expressive)]',
  'open:[&::details-content]:h-auto',
  'motion-reduce:[&::details-content]:transition-none',
);

function FaqList({ className }: { className?: string }) {
  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {FAQS.map((faq) => (
        <details
          key={faq.question}
          name="faq"
          className={cn(
            'group rounded-xl border border-border bg-surface shadow-xs',
            'transition-[border-color,box-shadow] duration-[var(--duration-base)]',
            'open:edge-gold open:shadow-md hover:border-primary/35',
            SMOOTH,
          )}
        >
          <summary className="flex cursor-pointer list-none items-start justify-between gap-4 rounded-xl p-5 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] sm:p-6 [&::-webkit-details-marker]:hidden">
            <span className="font-display text-lg leading-snug text-foreground sm:text-xl">
              {faq.question}
            </span>
            <span
              aria-hidden="true"
              className="grid size-8 shrink-0 place-items-center rounded-full border border-border text-muted-foreground transition-[rotate,background-color,color,border-color] duration-[var(--duration-base)] ease-[var(--ease-out-expressive)] group-open:rotate-45 group-open:border-transparent group-open:bg-primary group-open:text-primary-foreground motion-reduce:transition-none"
            >
              <Plus className="size-4" />
            </span>
          </summary>
          <div className="px-5 pb-6 leading-relaxed text-pretty text-subtle-foreground sm:px-6">
            {faq.answer}
          </div>
        </details>
      ))}
    </div>
  );
}

/**
 * Native <details>/<summary>.
 *
 * Zero JavaScript, keyboard-operable, announced correctly by screen readers,
 * expandable before hydration, and findable by the browser's own in-page search
 * (Chrome expands closed <details> when matching text). A JS accordion would be
 * strictly worse on every one of those.
 *
 * `name="faq"` makes the group mutually exclusive — the platform's own
 * accordion behaviour, no state management required.
 *
 * `layout="section"` is the home-page band; `layout="page"` is the body of
 * /faq, which already has its title in the page header — so it drops the
 * heading and sets a "still have a question?" panel beside the list.
 */
export function Faq({ layout = 'section' }: { layout?: 'section' | 'page' }) {
  if (layout === 'page') {
    return (
      <Section width="default" spacing="md">
        <div className="grid gap-10 lg:grid-cols-[1fr_2fr] lg:gap-16">
          <aside className="flex flex-col gap-6 lg:sticky lg:top-28 lg:self-start">
            <SectionHeading
              overline="Before you trust us"
              title="The things people ask first"
              titleSize="compact"
              align="start"
              reveal={false}
            />
            <div className="flex flex-col gap-4 rounded-2xl border border-border bg-tint p-6">
              <MessageCircleQuestion className="size-6 text-primary" aria-hidden="true" />
              <p className="font-display text-xl leading-snug text-foreground">
                Still have a question?
              </p>
              <p className="text-sm leading-relaxed text-subtle-foreground">
                A person reads every message. Safeguarding concerns go to the front of the queue.
              </p>
              <Button asChild variant="outline" shape="pill" className="self-start">
                <Link href="/contact">
                  Talk to us <ArrowRight data-icon="trailing" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </aside>
          <FaqList />
        </div>
      </Section>
    );
  }

  return (
    <Section
      id="faq"
      overline="Questions"
      title="Things people ask before they trust us"
      width="content"
      rule="ornament"
    >
      <FaqList className="mx-auto max-w-3xl" />
      <p className="mt-10 text-center text-sm text-muted-foreground">
        Something we have not answered?{' '}
        <Link
          href="/contact"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Ask a person
        </Link>
        .
      </p>
    </Section>
  );
}
