'use client';

import { useEffect } from 'react';

import { ErrorState } from '@/shared/feedback/error-state';
import { Container } from '@/shared/layout/container';
import { SiteHeader } from '@/shared/layout/site-header';

/**
 * The app-wide error boundary — the one that was missing.
 *
 * Until this file existed, an uncaught throw in any route segment fell all the
 * way through to Next's built-in 500 screen: unstyled, off-brand, no way back
 * into the product, and (because the built-in page renders its own document) no
 * theme, no fonts and no header. On a public route that is the entire first
 * impression.
 *
 * It carries its own chrome for the same reason `not-found.tsx` does: this
 * renders inside the *root* layout, and the route group's layout — which is what
 * adds `PublicShell` — has been replaced along with the page that threw. The
 * groups that have their own shell get their own boundary instead, so the
 * sidebar survives there.
 *
 * Deliberately no `account` slot, exactly as in `not-found.tsx`: this file is
 * part of every route's render tree, so a session read here would make every
 * statically prerendered route dynamic.
 *
 * And deliberately no `SiteFooter`, which `not-found.tsx` *can* have and this
 * cannot: an error boundary must be a Client Component, and the footer reaches
 * `HijriDate`, which calls `cacheLife()` from `next/cache`. Pulling it across the
 * client boundary fails the build — correctly, since that is a server-only API.
 * The header is safe because it is already `'use client'`, and it carries the one
 * thing someone stuck here needs: the way home.
 */
export default function AppError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    // The server already logged the cause against this digest. This records the
    // client half — which boundary caught it, and on which route.
    console.error('[error boundary: app]', error);
  }, [error]);

  return (
    <>
      <SiteHeader />
      <main id="main" className="bg-dawn relative flex flex-1 items-center overflow-hidden">
        <Container>
          <ErrorState error={error} retry={unstable_retry} />
        </Container>
      </main>
    </>
  );
}
