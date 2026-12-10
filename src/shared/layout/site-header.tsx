'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { useMotionValueEvent, useScroll } from 'motion/react';
import {
  Suspense,
  useEffect,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from 'react';

import { isHashHref, primaryNav } from '@/config/nav';
import { siteConfig } from '@/config/site';
import { cn } from '@/lib/utils/cn';
import { CrescentMark } from '@/shared/islamic/crescent-mark';
import { Container } from './container';
import { NAV_PREFETCH } from './nav-prefetch';

/**
 * A nav item. Hash destinations are a plain `<a>` — `next/link` on Next 16.2.12
 * caches the fragment into the route's canonical URL, so the next hash link
 * appended to it (`/#how-it-works#services`), and a click on the hash you are
 * already at did not scroll. `isHashHref` in `config/nav.ts` has the detail.
 */
function NavLink({ href, ...props }: Omit<ComponentProps<'a'>, 'href'> & { href: string }) {
  if (isHashHref(href)) return <a href={href} {...props} />;
  // `usePathname()` reads the route, which Cache Components treats as uncached
  // on dynamic routes — so it sits behind a boundary. The fallback is the same
  // link without the current-page marker, so it occupies identical space.
  return (
    <Suspense fallback={<Link href={href} prefetch={NAV_PREFETCH} {...props} />}>
      <CurrentLink href={href} {...props} />
    </Suspense>
  );
}

/**
 * The current section is marked for assistive tech and, through `link-underline`,
 * held open as a gold hairline for everyone else. `/` only matches itself;
 * anything else matches its subtree (`/scholars/some-slug`).
 */
function CurrentLink({ href, ...props }: Omit<ComponentProps<'a'>, 'href'> & { href: string }) {
  const pathname = usePathname();
  const current =
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      prefetch={NAV_PREFETCH}
      aria-current={current ? 'page' : undefined}
      {...props}
    />
  );
}

/**
 * Client because of two genuine needs: the scroll-linked glass transition and
 * the mobile disclosure. There is no data here, so the cost is a small static
 * bundle rather than a hydration payload.
 */
export function SiteHeader({
  notifications,
  account,
}: {
  notifications?: ReactNode;
  /**
   * The sign-in buttons or the account controls, resolved on the server.
   * A slot rather than a prop, because this component cannot read the session
   * and must not guess — it used to hardcode "Log in" and showed it to everyone.
   */
  account?: ReactNode;
}) {
  const { scrollY } = useScroll();
  const [solid, setSolid] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useMotionValueEvent(scrollY, 'change', (y) => setSolid(y > 24));

  // Close on Escape and lock the page behind the open sheet.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  return (
    <header
      className={cn(
        'sticky top-0 z-50 transition-[background-color,box-shadow,border-color] duration-300',
        // An open sheet forces the solid state, so the bar and the sheet below
        // it read as one surface rather than a transparent strip over a panel.
        solid || menuOpen
          ? 'border-b border-border bg-surface/95 shadow-sm backdrop-blur-md'
          : 'border-b border-border bg-background/95 backdrop-blur-sm',
      )}
    >
      {/* A gold hairline along the bottom edge once the header goes solid, so
          the chrome is bounded the way an inscription band is. A real element
          rather than a border, because the border is already carrying the glass
          edge and a gradient cannot be a border-color. */}
      <span
        aria-hidden="true"
        data-decorative
        className={cn(
          'pointer-events-none absolute inset-x-0 bottom-0 h-px transition-opacity duration-300',
          solid || menuOpen ? 'opacity-100' : 'opacity-0',
        )}
        style={{ backgroundImage: 'var(--gradient-gold-rule)' }}
      />
      <Container>
        <div className="flex min-h-[4.25rem] flex-wrap items-center justify-between gap-x-6 gap-y-2 py-2 min-[621px]:min-h-[5.25rem]">
          {/* Chrome does not prefetch — see `nav-prefetch.ts`. These five links are
              on every screen in the product and were firing ~20 background RSC
              requests per page view between them. */}
          <Link
            href="/"
            prefetch={NAV_PREFETCH}
            className="group flex shrink-0 items-center gap-2.5 rounded-md text-primary"
            aria-label={`${siteConfig.name} home`}
          >
            <span className="grid size-10 place-items-center">
              <CrescentMark className="size-9 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-rotate-12 motion-reduce:transition-none motion-reduce:group-hover:rotate-0" />
            </span>
            <span className="font-display text-[1.75rem] tracking-tight text-primary min-[621px]:text-3xl">
              {siteConfig.name}
            </span>
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-x-6 min-[621px]:flex lg:gap-x-9">
            {primaryNav.map((item) => (
              <NavLink
                key={item.href}
                href={item.href}
                /* The gold underline grows from the centre (link-underline); the
                   colour shift alongside it means the line is never the only
                   hover signal. */
                className="rounded-sm link-underline px-1 py-3 text-[1.0625rem] font-medium text-foreground hover:text-primary aria-[current=page]:font-semibold aria-[current=page]:text-primary"
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {/* Server-rendered slot: the bell needs the session, which a client
                component cannot read. */}
            {notifications}
            {/* The account cluster collapses into the menu sheet at <=620px, so the
                bar is logo + menu button only (design v3 Mobile). */}
            <div className="hidden items-center gap-2 min-[621px]:flex">{account}</div>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              className="grid size-12 place-items-center rounded-xl border-2 border-primary bg-surface text-primary transition-colors hover:bg-primary-subtle min-[621px]:hidden"
            >
              {menuOpen ? <X className="size-6" /> : <Menu className="size-6" />}
              <span className="sr-only">{menuOpen ? 'Close menu' : 'Open menu'}</span>
            </button>
          </div>
        </div>
      </Container>

      {menuOpen && (
        /* A full-height sheet under the bar rather than a dropdown: the links
           are the only thing on screen, set in the display face, and the
           account actions sit at the foot where a thumb reaches them. The
           entrance is CSS (noor-sheet-in + enter-fade-up), so reduced motion is
           handled by the stylesheet's own brake. */
        <div
          id="mobile-nav"
          className="absolute inset-x-0 top-full h-[calc(100dvh-4.25rem)] animate-[noor-sheet-in_var(--duration-base)_var(--ease-out-expressive)_both] overflow-y-auto border-t border-border bg-surface min-[621px]:hidden"
        >
          <Container className="flex min-h-full flex-col gap-8 py-8">
            <nav aria-label="Main" className="flex flex-col">
              {primaryNav.map((item, i) => (
                <NavLink
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  style={{ '--enter-step': i } as CSSProperties}
                  className="flex enter-fade-up items-center justify-between border-b border-border py-4 font-display text-2xl tracking-tight text-heading transition-colors hover:text-primary aria-[current=page]:text-primary"
                >
                  {item.label}
                  <span aria-hidden="true" className="text-xl text-accent-text rtl:rotate-180">
                    ›
                  </span>
                </NavLink>
              ))}
            </nav>
            {/* The same slot as the desktop cluster, restyled for the sheet
                rather than duplicated — two copies would drift, and only one of
                them would be the one anyone tested. The arbitrary variants undo
                the `hidden sm:inline-flex` the desktop buttons carry and let
                them fill the width here. */}
            <div className="mt-auto flex flex-col gap-3 pb-[env(safe-area-inset-bottom)] [&_a]:inline-flex [&_a]:min-h-14 [&_a]:w-full [&_button]:inline-flex [&_button]:w-full [&_form]:w-full">
              <p
                aria-hidden="true"
                lang="ar"
                className="mb-1 text-center type-arabic-display"
              >
                نور
              </p>
              {account}
            </div>
          </Container>
        </div>
      )}
    </header>
  );
}
