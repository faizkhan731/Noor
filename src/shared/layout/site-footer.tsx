import Link from 'next/link';

import { footerNav, isHashHref } from '@/config/nav';
import { siteConfig } from '@/config/site';
import { HijriDate } from '@/features/islamic/hijri-date';
import { CalligraphyMark } from '@/shared/islamic/calligraphy-mark';
import { CrescentMark } from '@/shared/islamic/crescent-mark';
import { GeometricPattern } from '@/shared/islamic/geometric-pattern';
import { OrnamentDivider } from '@/shared/islamic/ornament-divider';
import { Container } from './container';
import { NAV_PREFETCH } from './nav-prefetch';

export function SiteFooter() {
  const year = 2026;

  return (
    /* Deep ink, bounded by a gold hairline. The footer used to stack a muqarnas,
       a strapwork band and a girih plane above its links — three ornaments in
       one band, which is where the page read as busy rather than rich
       (ADR-008). Now: one pattern strip in the top margin, where nothing sits
       (Zone 1), and the brand word bled off the corner. The link columns are
       14px text and get no pattern at all (Zone 3). `surface-ink` remaps every
       token, so the text and links below need no colour of their own. */
    <footer className="grain relative mt-auto overflow-hidden border-t border-[var(--ornament-gold-line)] surface-ink">
      <div className="relative h-20 sm:h-24" aria-hidden="true" data-decorative>
        <GeometricPattern motif="strapwork" scale={64} tone="ink" strokeWidth={1.2} fade="bottom" />
      </div>

      {/* The brand word, in the trailing corner of the pattern strip — Zone 1,
          clear of every link and the disclaimer below. Inside the footer's
          overflow-hidden with no negative inset, so it cannot widen the page. */}
      <CalligraphyMark
        tone="ink-quiet"
        className="absolute end-0 top-0 hidden h-20 w-auto sm:h-24 lg:block"
      />

      <Container className="relative pb-12">
        <div className="grid gap-12 sm:grid-cols-2 lg:grid-cols-[1.6fr_repeat(4,1fr)] lg:gap-10">
          <div className="flex flex-col gap-4">
            <Link
              href="/"
              prefetch={NAV_PREFETCH}
              className="flex w-fit items-center gap-2.5 rounded-md text-primary"
            >
              <CrescentMark className="size-8" />
              <span className="font-display text-2xl tracking-tight text-foreground">
                {siteConfig.name}
              </span>
            </Link>
            <p className="max-w-xs text-sm leading-relaxed text-subtle-foreground">
              A verification and booking rail for Islamic religious services. Credentials reviewed
              by hand. Reviews tied to real engagements.
            </p>
            <div className="mt-2 text-sm text-muted-foreground">
              <span className="mb-1 block type-overline">Today</span>
              <HijriDate className="text-subtle-foreground" />
            </div>
          </div>

          {footerNav.map((group) => (
            <nav key={group.title} aria-label={group.title} className="flex flex-col gap-4">
              <h2 className="type-overline">{group.title}</h2>
              <ul className="flex flex-col gap-3">
                {group.items.map((item) => (
                  <li key={item.href}>
                    {/* A fragment link is a plain <a>: `next/link` caches the
                        hash into the route's canonical URL on Next 16.2.12 and
                        the next one appends to it. See `isHashHref`. */}
                    {isHashHref(item.href) ? (
                      <a
                        href={item.href}
                        className="link-underline text-sm text-subtle-foreground hover:text-foreground"
                      >
                        {item.label}
                      </a>
                    ) : (
                      <Link
                        href={item.href}
                        prefetch={NAV_PREFETCH}
                        className="link-underline text-sm text-subtle-foreground hover:text-foreground"
                      >
                        {item.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <OrnamentDivider size="md" className="mt-14" />
        <div className="mt-8 flex flex-col gap-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {siteConfig.name}. Built with care for the ummah.
          </p>
          <p className="max-w-xl text-xs leading-relaxed">
            Noor verifies documents and identity. It does not certify religious authority, issue
            rulings, or endorse any school of thought.
          </p>
        </div>
      </Container>
    </footer>
  );
}
