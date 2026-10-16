import Link from 'next/link';
import { ArrowRight, BookOpen, HeartHandshake, Landmark, MessagesSquare } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { Section } from '@/shared/layout/section';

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
    <Section
      id="services"
      overline="Browse by service"
      title="What do you need help with?"
      description="From leading Tarawih to a child’s first Noorani Qaida lesson. Choose a service to see every scholar who offers it."
      align="start"
      tone="sunken"
      rule
    >
      {/* `items-start`: the groups hold one to eight services, and stretched to
          one height the short ones were mostly empty card. */}
      <ul className="grid items-start gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
        {groups.map((group) => {
          const Icon = group.icon;
          const headingId = `services-${group.category}`;
          return (
            <li
              key={group.category}
              className="flex flex-col rounded-xl border border-border bg-surface p-5 shadow-sm sm:p-6"
            >
              <div className="mb-3 flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-10 shrink-0 place-items-center bg-primary-subtle arch-pointed text-primary-subtle-foreground"
                >
                  <Icon className="mt-1 size-4" />
                </span>
                <h3 id={headingId} className="font-display text-xl leading-tight text-foreground">
                  {group.title}
                </h3>
              </div>
              <ul aria-labelledby={headingId} className="flex flex-col">
                {group.items.map((service) => (
                  <li key={service.slug} className="border-b border-border last:border-b-0">
                    <Link
                      href={`/scholars?service=${encodeURIComponent(service.slug)}`}
                      /* Thirteen links in one section; prefetching them all on a
                         home-page view is the amplification `nav-prefetch.ts`
                         measured and removed. */
                      prefetch={false}
                      className="group flex items-center justify-between gap-3 rounded-md py-2.5 text-sm text-subtle-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                    >
                      {service.name}
                      <ArrowRight
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transition-none rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
