import Link from 'next/link';
import { ArrowRight, BookOpen, HeartHandshake, Landmark, MessagesSquare } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { Band, H2, Lede } from './page-kit';
import { Chip } from '@/shared/ui/badge';

/** Bento widths at md and up, out of twelve columns. */
const SPAN: Record<string, string> = {
  masjid: 'md:col-span-5',
  teaching: 'md:col-span-7',
  occasion: 'md:col-span-6',
  guidance: 'md:col-span-6',
};

/** The view-model: what this section needs from a catalogue row, nothing more. */
export type ServiceLink = { slug: string; name: string; category: string };

/**
 * `services.category` is a grouping word for the database (`masjid`, `teaching`,
 * …). These are the headings a visitor reads. A category added later and not
 * listed here still renders, under its own name, rather than vanishing.
 */
const GROUPS: { category: string; title: string; icon: LucideIcon }[] = [
  { category: 'masjid', title: 'For the masjid', icon: Landmark },
  { category: 'teaching', title: 'Teaching', icon: BookOpen },
  { category: 'occasion', title: 'Occasions', icon: HeartHandshake },
  { category: 'guidance', title: 'Guidance', icon: MessagesSquare },
];

/**
 * Browse by service — the destination of the header's "Services" link.
 *
 * That link pointed at `/#services` for as long as it existed, and nothing on
 * the home page carried the id, so it scrolled nowhere. Every service a scholar
 * can list is here, each one a link into the directory with that filter applied
 * (`/scholars?service=<slug>`), so the section is generated from the same
 * catalogue the filter panel uses and cannot offer a service the search does not
 * understand.
 *
 * Service names and links are Zone 3 content: no ornament behind them (ADR-007).
 * A server component with no client children, so it costs no JavaScript.
 */
export function ServicesDirectory({ services }: { services: ServiceLink[] }) {
  const known = new Set(GROUPS.map((g) => g.category));
  const groups = [
    ...GROUPS,
    ...[...new Set(services.map((s) => s.category))]
      .filter((c) => !known.has(c))
      .map((c) => ({
        category: c,
        title: c.charAt(0).toUpperCase() + c.slice(1),
        icon: BookOpen,
      })),
  ]
    .map((g) => ({ ...g, items: services.filter((s) => s.category === g.category) }))
    .filter((g) => g.items.length > 0);

  if (groups.length === 0) return null;

  return (
    <Band id="services" tone="tint">
      <div className="flex flex-col gap-10">
        <div className="flex flex-col gap-4">
          <H2 className="max-w-[18ch]">What do you need help with?</H2>
          <Lede>
            From leading Tarawih to a child’s first Noorani Qaida lesson. Choose a service to see
            every scholar who offers it.
          </Lede>
        </div>
        <ul className="grid gap-4 sm:gap-5 md:grid-cols-12">
          {groups.map((group) => {
            const Icon = group.icon;
            const headingId = `services-${group.category}`;
            return (
              <li
                key={group.category}
                className={`flex flex-col gap-6 rounded-[18px] border border-border bg-surface p-6 sm:p-8 ${SPAN[group.category] ?? 'md:col-span-6'}`}
              >
                <div className="flex items-center gap-4">
                  <span
                    aria-hidden="true"
                    className="grid size-12 shrink-0 place-items-center rounded-full bg-primary-subtle text-primary"
                  >
                    <Icon className="size-6" />
                  </span>
                  <div className="flex flex-col">
                    <h3
                      id={headingId}
                      className="font-display text-2xl leading-tight font-medium text-heading"
                    >
                      {group.title}
                    </h3>
                    <span className="text-muted-foreground">
                      {group.items.length} {group.items.length === 1 ? 'service' : 'services'}
                    </span>
                  </div>
                </div>
                <ul aria-labelledby={headingId} className="flex flex-wrap gap-2.5">
                  {group.items.map((service) => (
                    <li key={service.slug}>
                      <Chip asChild size="md">
                        <Link
                          href={`/scholars?service=${encodeURIComponent(service.slug)}`}
                          /* Thirteen links in one section; prefetching them all on a
                             home-page view is the amplification `nav-prefetch.ts`
                             measured and removed. */
                          prefetch={false}
                        >
                          {service.name}
                          <ArrowRight
                            aria-hidden="true"
                            className="size-3.5 text-muted-foreground rtl:-scale-x-100"
                          />
                        </Link>
                      </Chip>
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      </div>
    </Band>
  );
}
