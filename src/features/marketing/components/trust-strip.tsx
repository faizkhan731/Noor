import { Heart, Lock, ShieldCheck } from 'lucide-react';

import { Container } from '@/shared/layout/container';

/**
 * Three promises, each one a fact of the product rather than a statistic:
 * documents are checked by a person (docs/03 verification), contact details are
 * gated until acceptance (PRD TS-1), and /pricing says Noor is free on both
 * sides. The live platform counts that used to sit here are not claimed any
 * more; a brand-new platform has no number worth leading with.
 */
const ITEMS = [
  {
    icon: ShieldCheck,
    title: 'Checked by a person',
    body: 'Certificates and ID, not a form field',
  },
  { icon: Lock, title: 'Your number stays private', body: 'Shared only after the scholar accepts' },
  { icon: Heart, title: 'Free for families', body: 'Scholars keep everything they earn' },
];

export function TrustStrip() {
  return (
    <section aria-label="What Noor promises" className="border-y border-border bg-surface">
      <Container>
        <ul className="grid gap-6 py-7 md:grid-cols-3 md:gap-12">
          {ITEMS.map((item) => (
            <li key={item.title} className="flex items-center gap-4">
              <item.icon
                className="size-10 shrink-0 text-primary"
                strokeWidth={1.6}
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold text-foreground">{item.title}</p>
                <p className="text-[15px] text-muted-foreground">{item.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
