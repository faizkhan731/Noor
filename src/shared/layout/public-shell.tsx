import { Suspense, type ReactNode } from 'react';

import { HeaderAccount, HeaderAccountSkeleton } from '@/features/auth/components/header-account';
import { HeaderNotifications } from '@/features/notifications/header-notifications';
import { TileBand } from '@/shared/islamic/tile-band';

import { SiteFooter } from './site-footer';
import { SiteHeader } from './site-header';

/**
 * Chrome shared by every public route group. Route groups cannot share a layout
 * file, so they share this component instead — one header and footer, not one
 * per group that slowly drift apart.
 */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <>
      {/* The tile band caps every public page (ADR-013); the one above the footer
          lives in `SiteFooter`. Decorative, full-width, scrolls away. */}
      <TileBand />
      <SiteHeader
        notifications={
          /* `null`, deliberately, and this is the one place it is right: the bell
             renders nothing for a signed-out visitor, who is most of this shell's
             traffic, so a space-occupying placeholder would leave a permanent empty
             square in the header of every marketing page. The reasoning — and the M7
             failure this shape caused elsewhere — is written out at
             `HeaderNotificationsFallback`, which `DashboardShell` uses instead. */
          <Suspense fallback={null}>
            <HeaderNotifications />
          </Suspense>
        }
        account={
          <Suspense fallback={<HeaderAccountSkeleton />}>
            <HeaderAccount />
          </Suspense>
        }
      />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
