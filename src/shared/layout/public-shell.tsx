import { Suspense, type ReactNode } from 'react';

import { HeaderAccount, HeaderAccountSkeleton } from '@/features/auth/components/header-account';
import { HeaderNotifications } from '@/features/notifications/header-notifications';
import { EdgeBorder } from '@/shared/islamic/edge-border';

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
      {/*
        The manuscript frame. `xl:` only, and that is load-bearing rather than
        conservative: below 1280px there is no gutter for it to occupy —
        Container is max-w-7xl with 20px of padding on a phone — so the band
        would either sit under the text or widen the document. The e2e suite
        asserts no horizontal overflow at 412px.

        Rendered last so it paints over section backgrounds, and `fixed`, which
        also means it contributes nothing to the document's scroll width.
      */}
      <EdgeBorder motif="chain" width={28} tone="ink" className="hidden xl:block" />
    </>
  );
}
