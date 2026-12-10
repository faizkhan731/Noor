import type { ReactNode } from 'react';

import { Container } from '@/shared/layout/container';
import { Enter } from '@/shared/motion/enter';

/**
 * The /scholars banner (ADR-013): a plain headline, one line of reassurance and
 * the search, on the page ground. No ornament — on a directory the header is a
 * tool, and the first row of results must sit above the fold on a laptop.
 *
 * The one thing to do here is type into the search field, so it sits directly
 * under the headline. Server component: the form is passed as `children`
 * because it belongs to another slice and a feature may not import a sibling.
 */
export function SearchHeader({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="border-b border-border">
      <Container className="flex flex-col gap-5 pt-8 pb-8 sm:pt-12 sm:pb-10">
        <div className="flex flex-col gap-2">
          <Enter lcp step={0} as="h1" className="type-h1 max-w-[24ch] text-heading">
            {title}
          </Enter>
          <Enter step={1} as="p" className="max-w-2xl text-lg text-muted-foreground">
            Every profile says exactly what Noor checked, and when. Phone and email stay private
            until a teacher accepts.
          </Enter>
        </div>
        <Enter step={2} className="flex w-full">
          {children}
        </Enter>
      </Container>
    </header>
  );
}
