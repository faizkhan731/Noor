import type { ReactNode } from 'react';
import { AlertTriangle, ChevronDown } from 'lucide-react';

import { Prose } from '@/shared/layout/page-header';
import { Section } from '@/shared/layout/section';

export type LegalHeading = { id: string; label: string };

/**
 * The long-form layout shared by /privacy, /terms and /safeguarding.
 *
 * A contents rail on the start side (sticky from `lg`), the document in a
 * single readable measure beside it. On a phone the contents collapse into a
 * native `<details>` above the text: zero JavaScript, keyboard-operable, and
 * the anchors work before hydration.
 *
 * Each `<h2>` in the document carries the `id` the contents link to, and
 * `scroll-mt` so a jumped-to heading lands below the sticky site header rather
 * than under it.
 *
 * The status notice ("draft — pending review") stays at the top of the text,
 * not in the rail: a reader who skips the contents must still meet it first.
 */
export function LegalDocument({
  headings,
  notice,
  children,
  footer,
}: {
  headings: LegalHeading[];
  /** The status callout. Rendered first, with a warning mark. */
  notice: ReactNode;
  children: ReactNode;
  /** Anything after the text — an emergency panel, a contact line. */
  footer?: ReactNode;
}) {
  const contents = (
    <ol className="flex flex-col gap-0.5 border-s border-border">
      {headings.map((h, i) => (
        <li key={h.id}>
          <a
            href={`#${h.id}`}
            className="-ms-px flex gap-3 border-s border-transparent py-1.5 ps-4 text-sm text-muted-foreground transition-colors hover:border-[var(--ornament-gold-line)] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
          >
            <span aria-hidden="true" className="w-5 shrink-0 text-accent-text" data-tabular>
              {String(i + 1).padStart(2, '0')}
            </span>
            {h.label}
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <Section width="default" spacing="md">
      <div className="grid gap-10 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-16">
        <aside className="lg:sticky lg:top-28 lg:self-start">
          {/* Phone: collapsible. */}
          <details className="group rounded-xl border border-border bg-surface shadow-xs lg:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-5 py-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] [&::-webkit-details-marker]:hidden">
              On this page
              <ChevronDown
                className="size-4 text-muted-foreground transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </summary>
            <nav aria-label="Contents" className="px-5 pb-5">
              {contents}
            </nav>
          </details>

          {/* Desktop: the rail. */}
          <nav aria-label="On this page" className="hidden flex-col gap-4 lg:flex">
            <p className="type-overline">On this page</p>
            {contents}
          </nav>
        </aside>

        <article className="max-w-3xl min-w-0">
          <div className="mb-12 flex items-start gap-4 rounded-xl border border-border bg-surface-sunken p-5 text-sm leading-relaxed text-subtle-foreground sm:p-6">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface ring-1 ring-border">
              <AlertTriangle className="size-4.5 text-accent-text" aria-hidden="true" />
            </span>
            <div className="pt-1.5">{notice}</div>
          </div>

          <Prose className="mx-0 max-w-none! text-[1.0625rem] leading-[1.8] [&_h2]:mt-12 [&_h2]:scroll-mt-28 [&_h2]:border-t [&_h2]:border-border [&_h2]:pt-10 [&_h2]:first:mt-0 [&_h2]:first:border-t-0 [&_h2]:first:pt-0">
            {children}
          </Prose>

          {footer}
        </article>
      </div>
    </Section>
  );
}
