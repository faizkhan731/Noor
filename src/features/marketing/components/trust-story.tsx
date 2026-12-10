import Link from 'next/link';
import { Check } from 'lucide-react';

import { Container } from '@/shared/layout/container';
import { Button } from '@/shared/ui/button';

/**
 * Verification, as the one deep-green panel of the page (ADR-013). The white card
 * is a labelled *specimen*: it names no person, date or institution, because it
 * diagrams the claim rather than quoting a real record.
 */
const CHECKS = [
  'Certificate checked with the institution',
  'Photo ID matched to the person',
  'Reviewed, and the date shown on the profile',
];

export function TrustStory() {
  return (
    <section id="verification" className="scroll-mt-24 pb-20 sm:pb-24">
      <Container>
        <div className="flex flex-wrap items-center gap-10 rounded-[28px] bg-[linear-gradient(135deg,var(--color-emerald-700),var(--color-emerald-800))] p-6 py-8 text-[#eef5ef] sm:gap-12 sm:p-16">
          <div className="flex min-w-0 flex-[1_1_26rem] flex-col items-start gap-[18px]">
            <h2 className="font-display text-[30px] leading-[1.1] font-medium tracking-[-0.015em] text-balance text-white sm:text-[44px]">
              What &ldquo;Sanad Verified&rdquo; means
            </h2>
            <p className="max-w-[32.5rem] text-[19px] text-[#d3e6dc]">
              It means a person at Noor looked at the paper. Each profile lists exactly what was
              checked, and the date.
            </p>
            <Button asChild variant="gold" className="max-sm:w-full">
              <Link href="/about#sanad">See how we verify</Link>
            </Button>
          </div>
          <div className="flex min-w-0 flex-[1_1_21rem] flex-col gap-1 rounded-[20px] bg-surface p-7 text-foreground">
            <p className="mb-2 font-display text-[22px] text-heading">What a profile shows</p>
            {CHECKS.map((c) => (
              <p key={c} className="flex gap-3 border-t border-border py-3">
                <Check className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
                {c}
              </p>
            ))}
            <p className="border-t border-border pt-3 text-sm text-muted-foreground">
              A check on documents and identity. Noor does not certify anyone&rsquo;s religious
              authority.
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}
