import { Suspense, type ReactNode } from 'react';

import { HeaderAccount, HeaderAccountSkeleton } from '@/features/auth/components/header-account';
import {
  HeaderNotifications,
  HeaderNotificationsFallback,
} from '@/features/notifications/header-notifications';
import { getSessionContext } from '@/lib/auth/session';
import { Skeleton } from '@/shared/ui/skeleton';
import type { Role } from '@/lib/auth/redirect';

import { getNavCounts } from './dashboard-counts';
import { dashboardNav } from './dashboard-nav';
import { DashboardSidebar } from './dashboard-sidebar';
import { SiteHeader } from './site-header';

const ROLE_LABEL: Record<Role, string> = {
  seeker: 'Your account',
  scholar: 'Teacher',
  moderator: 'Moderator',
  admin: 'Admin',
};

/**
 * Chrome for every signed-in route.
 *
 * The site header is kept — a dashboard that hides the way back to the public
 * site is a dashboard people get stuck in — and the sidebar is added beside the
 * content. No footer: a rail with its own scroll and a page footer underneath it
 * fight each other on every route.
 *
 * The sidebar reads the session and four counts, all runtime data, so it lives
 * behind its own Suspense boundary. The fallback is a rail of the same width, so
 * the content column does not jump sideways when it resolves — `fallback={null}`
 * here would shift the whole page 15rem on every navigation.
 */
export function DashboardShell({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader
        notifications={
          /* A fallback that occupies space: every route in this shell is behind
             `requireUser`, so the bell always resolves to something. See
             `HeaderNotificationsFallback` for why `PublicShell` differs. */
          <Suspense fallback={<HeaderNotificationsFallback />}>
            <HeaderNotifications />
          </Suspense>
        }
        account={
          <Suspense fallback={<HeaderAccountSkeleton />}>
            <HeaderAccount />
          </Suspense>
        }
      />

      <div className="mx-auto flex w-full max-w-[90rem] flex-1 flex-col px-4 sm:px-6 lg:flex-row lg:gap-10 lg:ps-0 lg:pe-8">
        <Suspense fallback={<SidebarFallback />}>
          <Sidebar />
        </Suspense>

        <main id="main" className="min-w-0 flex-1 pb-16">
          {children}
        </main>
      </div>
    </>
  );
}

async function Sidebar() {
  const ctx = await getSessionContext();
  // Signed out: the page's own `requireUser` is about to redirect, and rendering
  // a nav for nobody would flash a menu on the way out.
  if (!ctx) return <SidebarFallback />;

  const counts = await getNavCounts(ctx.user.id, ctx.role);

  return (
    <DashboardSidebar
      sections={dashboardNav(ctx.role)}
      counts={counts}
      roleLabel={ROLE_LABEL[ctx.role]}
    />
  );
}

function SidebarFallback() {
  return (
    <div
      aria-hidden="true"
      className="sticky top-18 hidden h-[calc(100dvh-4.5rem)] w-72 shrink-0 border-e border-border bg-surface px-4 py-8 lg:block"
    >
      {/* Same geometry as the real rail: the role line, then the items. */}
      <Skeleton className="mx-4 mb-5 h-5 w-24" />
      <div className="flex flex-col gap-2">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-12 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
