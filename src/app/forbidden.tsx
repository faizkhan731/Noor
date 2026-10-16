import Link from 'next/link';
import { ArrowRight, Home, Lock } from 'lucide-react';

import { Arch } from '@/shared/islamic/arch';
import { GeometricPattern } from '@/shared/islamic/geometric-pattern';
import { Container } from '@/shared/layout/container';
import { Eyebrow } from '@/shared/layout/section';
import { SiteFooter } from '@/shared/layout/site-footer';
import { SiteHeader } from '@/shared/layout/site-header';
import { Enter } from '@/shared/motion/enter';
import { Button } from '@/shared/ui/button';

/**
 * The 403 page — rendered, with HTTP 403, when `forbidden()` is called before
 * the response has started streaming (`experimental.authInterrupts`, ADR-010).
 *
 * In practice that is one call site: `app/403/page.tsx`, which calls
 * `forbidden()` and is therefore prerendered *as a 403*. The proxy rewrites every
 * refused request (non-staff on `/admin`, a seeker on a scholar-only page) to
 * `/403`, so the refusal answers 403 with the attempted URL still in the address
 * bar. `requireRole()` redirects to `/403` for the rare refusal the proxy did not
 * catch, and lands here too.
 *
 * **It brings its own chrome, and must not be reached from inside a streamed
 * boundary.** Measured on a production build: a `forbidden()` that fires before
 * streaming is rendered under the *root* layout only — no header unless this file
 * draws one — while one that fires inside a `<Suspense>` boundary is rendered
 * inside the nearest layout, so under `DashboardShell` this file's header and
 * `<main>` doubled up with the shell's. One component cannot be right in both
 * places, which is why `requireRole()` redirects rather than calling
 * `forbidden()` (see `lib/auth/guards.ts` and ADR-010).
 *
 * No `metadata` export: that is documented for `global-not-found` only. The
 * `/403` route carries the title and `robots`, and Next injects
 * `<meta name="robots" content="noindex">` into any 403 it renders.
 *
 * Deliberately no `account` slot, for the same reason as `not-found.tsx`: this
 * file is part of every route's render tree once `authInterrupts` is on, so a
 * session read here would be a session read everywhere and would turn static
 * routes into partial prerenders. The header still links home and to sign-in.
 */
export default function Forbidden() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="bg-dawn relative flex flex-1 items-center overflow-hidden">
        {/* Zone 2: a plane behind display text, so the quiet tier, vignetted to
          nothing under the copy (ADR-007). */}
        <GeometricPattern
          motif="girih"
          scale={120}
          tone="ink-quiet"
          strokeWidth={1.3}
          fade="vignette"
        />
        <Container className="relative flex flex-col items-center gap-6 py-20 text-center sm:py-28">
          <Enter>
            {/* Ornament inside the arch sits behind an icon, never text. */}
            <Arch
              bordered
              className="grid h-44 w-32 place-items-center bg-primary-subtle text-primary-subtle-foreground shadow-md"
            >
              <GeometricPattern motif="zellige" scale={44} tone="ink" />
              <span className="relative grid size-14 place-items-center rounded-full bg-surface shadow-sm ring-1 ring-[var(--ornament-gold-line)]">
                <Lock className="size-6 text-primary" aria-hidden="true" />
              </span>
            </Arch>
          </Enter>
          <Enter step={1}>
            <Eyebrow>Error 403 · Restricted</Eyebrow>
          </Enter>
          <Enter as="h1" lcp step={2} className="max-w-[18ch] type-display-lg text-balance">
            You don’t have access to this page
          </Enter>
          <Enter step={3}>
            <p className="type-lede max-w-prose text-pretty text-subtle-foreground">
              You are signed in, but this area is restricted. If you believe you should have access,
              contact whoever administers your account.
            </p>
          </Enter>
          <Enter step={4} className="mt-2 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" shape="pill">
              <Link href="/">
                <Home aria-hidden="true" /> Go home
              </Link>
            </Button>
            <Button asChild size="lg" shape="pill" variant="outline">
              <Link href="/contact">
                Contact support
                <ArrowRight data-icon="trailing" className="rtl:rotate-180" aria-hidden="true" />
              </Link>
            </Button>
          </Enter>
        </Container>
      </main>
      <SiteFooter />
    </>
  );
}
