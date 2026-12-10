import { cn } from '@/lib/utils/cn';
import { Container } from '@/shared/layout/container';

const STEPS = [
  {
    title: 'Search',
    body: 'Tell us what you need and where. Filter by title, language, online or in person. No account needed.',
  },
  {
    title: 'Read what was checked',
    body: 'Every profile shows the certificates and ID Noor verified, and when.',
  },
  {
    title: 'Send an enquiry',
    body: 'The scholar replies in the app. Phone numbers open once they accept.',
  },
];

/**
 * Three numbered steps, divided by thin vertical rules (ADR-013). One audience
 * (the family); scholars have their own closing row, so the old two-tab switch
 * is gone — it carried no data, only a second copy of the same idea.
 */
export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 pt-16 pb-10 sm:pt-20">
      <Container className="flex flex-col gap-10 sm:gap-12">
        <h2 className="max-w-[16ch] font-display text-[30px] leading-[1.1] font-medium tracking-[-0.015em] text-balance text-heading sm:text-[44px]">
          Three steps, no guesswork
        </h2>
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
      </Container>
    </section>
  );
}
