'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  BellRing,
  Check,
  Bookmark,
  ClipboardList,
  Flag,
  GraduationCap,
  Handshake,
  Home,
  Inbox,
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
} from 'lucide-react';

import { cn } from '@/lib/utils/cn';
import { siteConfig } from '@/config/site';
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
            <h2 className="mb-1 px-4 font-sans text-base font-semibold text-muted-foreground">
              {section.title}
            </h2>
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
                  'group relative flex min-h-12 items-center gap-3 rounded-xl px-4 py-2 text-[1.0625rem] font-medium',
                  'transition-[color,background-color] duration-200',
                  // The active marker is a bar at the inline start as well as
                  // a fill, so the current page is not signalled by hue alone.
                  "before:absolute before:inset-y-2.5 before:start-0 before:w-1 before:rounded-full before:content-['']",
                  active
                    ? 'bg-tint font-semibold text-primary-subtle-foreground before:bg-primary'
                    : 'text-subtle-foreground before:bg-transparent hover:bg-surface-sunken hover:text-foreground',
                )}
              >
                <Icon
                  className={cn(
                    'size-5 shrink-0 transition-colors',
                    active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground',
                  )}
                  aria-hidden="true"
                />
                <span className="flex-1 truncate">{item.label}</span>
                {active && <Check className="size-5 shrink-0 text-primary" aria-hidden="true" />}
                {count > 0 && (
                  <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-accent-subtle px-2 py-0.5 text-sm font-bold text-accent-on-subtle tabular-nums ring-1 ring-[var(--gold-hairline)]">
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
      {/* Mobile strip. Below `lg:` the rail becomes a row of links that scrolls
          sideways, so the page has ONE menu button (the site header's, which also
          holds sign out) instead of two that do different things. 48px targets;
          the current page is marked by a fill and a bottom bar, not hue alone. */}
      <nav
        aria-label="Dashboard"
        className="sticky top-18 z-30 -mx-4 overflow-hidden border-b border-border bg-surface px-4 sm:-mx-6 sm:px-6 lg:hidden"
      >
        <ul className="flex min-w-0 gap-1 overflow-x-auto py-2">
          {sections
            .flatMap((section) => section.items)
            .map((item) => {
              const active = item.href === activeHref;
              const count = item.badge ? (counts[item.badge] ?? 0) : 0;
              return (
                <li key={item.href} className="shrink-0">
                  <Link
                    href={item.href}
                    prefetch={false}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-12 items-center gap-2 rounded-xl px-4 text-base font-medium whitespace-nowrap',
                      active
                        ? 'bg-tint font-semibold text-primary-subtle-foreground shadow-[inset_0_-3px_0_var(--primary)]'
                        : 'text-subtle-foreground hover:bg-surface-sunken',
                    )}
                  >
                    {item.label}
                    {count > 0 && (
                      <span className="rounded-full bg-accent-subtle px-2 text-sm font-bold text-accent-on-subtle tabular-nums">
                        {count > 99 ? '99+' : count}
                        <span className="sr-only"> {BADGE_NOUN[item.badge!]}</span>
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
        </ul>
      </nav>

      {/* Desktop rail. `top-18` clears the sticky site header; the height
          calculation is what lets the rail scroll independently of the page. */}
      <aside className="sticky top-18 hidden h-[calc(100dvh-4.5rem)] w-72 shrink-0 overflow-y-auto border-e border-border bg-surface px-4 py-8 lg:block">
        <p className="mb-5 px-4 text-base font-semibold text-accent-text">{roleLabel}</p>
        {nav}
        <Link
          href="/"
          className="mt-8 mb-2 flex min-h-12 items-center gap-2 rounded-xl px-4 text-base text-muted-foreground transition-colors hover:bg-surface-sunken hover:text-foreground"
        >
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
          Back to {siteConfig.name}
        </Link>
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
