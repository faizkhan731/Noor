'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  BellRing,
  Bookmark,
  ClipboardList,
  Flag,
  GraduationCap,
  Handshake,
  Home,
  Inbox,
  LayoutGrid,
  type LucideIcon,
  Mail,
  MapPin,
  Pencil,
  Quote,
  ScrollText,
  Search,
  Send,
  Settings,
  Shield,
  Star,
  User,
  Users,
  X,
} from 'lucide-react';

import { cn } from '@/lib/utils/cn';
import { siteConfig } from '@/config/site';
import { CrescentMark } from '@/shared/islamic/crescent-mark';
import type { DashboardIcon, DashboardNavSection } from './dashboard-nav';

const ICONS: Record<DashboardIcon, LucideIcon> = {
  home: Home,
  user: User,
  edit: Pencil,
  search: Search,
  bookmark: Bookmark,
  alert: BellRing,
  inbox: Inbox,
  mail: Mail,
  send: Send,
  clipboard: ClipboardList,
  bell: Bell,
  settings: Settings,
  shield: Shield,
  users: Users,
  star: Star,
  flag: Flag,
  chart: BarChart3,
  graduation: GraduationCap,
  handshake: Handshake,
  quote: Quote,
  map: MapPin,
  scroll: ScrollText,
};

/** What each badge's number actually counts, for the screen-reader suffix. */
const BADGE_NOUN: Record<string, string> = {
  unreadMessages: 'unread',
  unreadNotifications: 'unread',
  openApplications: 'live',
  openRequests: 'open',
  openContactMessages: 'open',
};

export type NavCounts = Partial<{
  unreadMessages: number;
  openApplications: number;
  openRequests: number;
  unreadNotifications: number;
  openContactMessages: number;
}>;

/**
 * The dashboard sidebar: a fixed rail on desktop, a slide-over on mobile.
 *
 * Client, for three reasons that all need the browser — the active-route
 * highlight from `usePathname`, the mobile disclosure, and closing that
 * disclosure on navigation. It takes the section list as a prop rather than
 * computing it, so the role lookup stays on the server.
 */
export function DashboardSidebar({
  sections,
  counts,
  roleLabel,
}: {
  sections: DashboardNavSection[];
  counts: NavCounts;
  roleLabel: string;
}) {
  const pathname = usePathname();

  /*
    The sheet closes on navigation, and that is *derived* rather than
    synchronised.

    Storing the route the sheet was opened on and comparing it to the current
    one means a navigation closes it with no effect and no extra render — where
    `useEffect(() => setOpen(false), [pathname])` would paint the sheet over the
    new page for a frame first, then close it. React's own guidance (and the
    `react-hooks/set-state-in-effect` rule that flagged the earlier version)
    points the same way: this is state that can be computed, not state that
    needs syncing.
  */
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn !== null && openedOn === pathname;
  const setOpen = (next: boolean) => setOpenedOn(next ? pathname : null);

  // Escape closes, and the page behind the sheet stops scrolling. `setOpenedOn`
  // is the dependency rather than the `setOpen` wrapper: a setter from useState
  // is stable, whereas the wrapper is a new function every render and would
  // re-subscribe the listener on each one.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenedOn(null);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open]);

  const activeHref = sections
    .flatMap((section) => section.items.map((item) => item.href))
    .filter((href) => matchesRoute(pathname, href))
    .reduce<string | null>(
      (best, href) => (!best || href.length > best.length ? href : best),
      null,
    );

  const nav = (
    <nav aria-label="Dashboard" className="flex flex-col gap-6">
      {sections.map((section, i) => (
        <div key={section.title ?? i} className="flex flex-col gap-1">
          {section.title && (
            <h2 className="mb-1 px-3 type-overline text-muted-foreground">{section.title}</h2>
          )}
          {section.items.map((item) => {
            const Icon = ICONS[item.icon];
            // Among prefix matches the longest href wins, so `/dashboard/profile/edit`
            // lights "Edit profile" and not also "My profile".
            const active = item.href === activeHref;
            const count = item.badge ? (counts[item.badge] ?? 0) : 0;

            return (
              <Link
                key={item.href}
                href={item.href}
                /*
                  Prefetching is off for the whole rail, and this is a correctness
                  fix as much as a performance one.

                  Every one of these destinations is an authenticated, per-user,
                  uncacheable page. With the default `prefetch="auto"` all of them
                  are in the viewport at once, so *every* dashboard page view fired
                  a burst of RSC requests — measured at 13 links producing dozens of
                  requests, several `_rsc` segment variants each — which is a full
                  server render of every other dashboard page for a navigation the
                  user has not made.

                  The visible symptom was worse than the waste. `next start` serves
                  HTTP/1.1, so the burst saturates the browser's six-connection pool,
                  and a click made while it is draining is **silently lost**: the
                  anchor receives the click, Next's handler calls preventDefault, the
                  RSC request goes out, and `pushState` never happens. Measured on
                  `/admin/scholars`, which navigated on 1 of 6 attempts against 6 of 6
                  for `/admin/bookings` once the burst had finished — same component,
                  same markup, only a different moment. Two E2E failures were this.

                  Prefetch stays on everywhere it earns its place: the public
                  discovery links, where the destination is cached and shared.
                */
                prefetch={false}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium',
                  'transition-[color,background-color] duration-200',
                  // The active marker is a bar at the inline start as well as
                  // a fill, so the current page is not signalled by hue alone.
                  "before:absolute before:inset-y-2 before:start-0 before:w-[3px] before:rounded-full before:content-['']",
                  active
                    ? 'bg-primary-subtle text-primary-subtle-foreground before:bg-primary'
                    : 'text-subtle-foreground before:bg-transparent hover:bg-surface-sunken hover:text-foreground',
                )}
              >
                <Icon
                  className={cn(
                    'size-4.5 shrink-0 transition-colors',
                    active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground',
                  )}
                  aria-hidden="true"
                />
                <span className="flex-1 truncate">{item.label}</span>
                {count > 0 && (
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[0.6875rem] font-semibold text-primary-foreground tabular-nums shadow-xs">
                    {count > 99 ? '99+' : count}
                    {/* The number alone announces as a bare digit next to the
                        label, so it needs a noun — and the right noun. "My
                        requests 2 unread" is not what that number means. */}
                    <span className="sr-only"> {BADGE_NOUN[item.badge!]}</span>
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <>
      {/* Mobile bar. Sticky under the site header, which is `top-0 h-18`. */}
      <div className="sticky top-18 z-30 flex items-center gap-3 border-b border-border bg-surface/95 px-4 py-3 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-controls="dashboard-nav"
          className="inline-flex items-center gap-2 rounded-lg border border-border-strong px-3 py-2 text-sm font-medium hover:bg-surface-sunken"
        >
          <LayoutGrid className="size-4" aria-hidden="true" />
          Menu
        </button>
        <span className="type-overline text-muted-foreground">{roleLabel}</span>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-overlay"
            onClick={() => setOpen(false)}
          />
          <div
            id="dashboard-nav"
            className="absolute inset-y-0 start-0 flex w-72 max-w-[85vw] animate-[noor-sheet-in_var(--duration-base)_var(--ease-out-expressive)_both] flex-col gap-6 overflow-y-auto border-e border-border bg-surface p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <Link href="/" className="flex items-center gap-2 text-primary">
                <CrescentMark className="size-6" />
                <span className="font-display text-lg tracking-tight">{siteConfig.name}</span>
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="grid size-9 place-items-center rounded-lg hover:bg-surface-sunken"
              >
                <X className="size-5" aria-hidden="true" />
                <span className="sr-only">Close menu</span>
              </button>
            </div>
            {nav}
          </div>
        </div>
      )}

      {/* Desktop rail. `top-18` clears the sticky site header; the height
          calculation is what lets the rail scroll independently of the page. */}
      <aside className="sticky top-18 hidden h-[calc(100dvh-4.5rem)] w-60 shrink-0 overflow-y-auto border-e border-border py-8 pe-5 lg:block">
        <p className="mb-6 flex items-center gap-2 px-3 type-overline">
          <span aria-hidden="true" className="size-1.5 rotate-45 bg-[var(--ornament-gold-line)]" />
          {roleLabel}
        </p>
        {nav}
      </aside>
    </>
  );
}

// Exact match for the roots, prefix match for everything else — otherwise
// `/dashboard` lights up on every child route and the highlight stops meaning anything.
function matchesRoute(pathname: string, href: string): boolean {
  const isRoot = href === '/dashboard' || href === '/admin';
  return isRoot ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}
