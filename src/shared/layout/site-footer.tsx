import Link from 'next/link';

import { footerNav, isHashHref } from '@/config/nav';
import { siteConfig } from '@/config/site';
import { HijriDate } from '@/features/islamic/hijri-date';
import { CrescentMark } from '@/shared/islamic/crescent-mark';
import { TileBand } from '@/shared/islamic/tile-band';
import { Container } from './container';
import { NAV_PREFETCH } from './nav-prefetch';

export function SiteFooter() {
  const year = 2026;

  return (
    /* Design v3 (ADR-013): a white footer under the tile band. Light, not the
       ink band it used to be — the band is the ornament, the links and the
       trust note are Zone 3 and carry none. */
    <footer className="relative mt-auto border-t border-border bg-surface">
      <TileBand />

      <Container className="relative pt-12 pb-10">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_repeat(4,1fr)] lg:gap-10">
          <div className="flex flex-col gap-4">
            <Link
              href="/"
              prefetch={NAV_PREFETCH}
              className="flex w-fit items-center gap-2.5 rounded-md text-primary"
            >
              <CrescentMark className="size-9" />
              <span className="font-display text-3xl tracking-tight text-primary">
                {siteConfig.name}
              </span>
            </Link>
            <p className="max-w-xs text-[0.9375rem] leading-relaxed text-muted-foreground">
              Noor checks documents and identity. It does not certify religious authority, issue
              rulings or endorse any school of thought.
            </p>
            <div className="mt-2 text-sm text-muted-foreground">
              <span className="mb-1 block type-overline">Today</span>
              <HijriDate className="text-subtle-foreground" />
            </div>
          </div>

          {footerNav.map((group) => (
            <nav key={group.title} aria-label={group.title} className="flex flex-col gap-3">
              <h2 className="type-overline">{group.title}</h2>
              <ul className="flex flex-col">
                {group.items.map((item) => (
                  <li key={item.href}>
                    {/* A fragment link is a plain <a>: `next/link` caches the
                        hash into the route's canonical URL on Next 16.2.12 and
                        the next one appends to it. See `isHashHref`. */}
                    {isHashHref(item.href) ? (
                      <a
                        href={item.href}
                        className="link-underline inline-block py-2 text-base text-foreground hover:text-primary"
                      >
                        {item.label}
                      </a>
                    ) : (
                      <Link
                        href={item.href}
                        prefetch={NAV_PREFETCH}
                        className="link-underline inline-block py-2 text-base text-foreground hover:text-primary"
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

        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-4 text-sm text-muted-foreground">
          <p>
            © {year} {siteConfig.name}. Built with care for the ummah.
          </p>
          <p>
            Photos: The Kaaba during Hajj and Masjid An-Nabawi in Madinah, by adliwahid, Wikimedia
            Commons, CC BY-SA 4.0.
          </p>
        </div>
      </Container>
    </footer>
  );
}
