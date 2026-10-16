import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Home, Lock } from 'lucide-react';

import { Arch } from '@/shared/islamic/arch';
import { GeometricPattern } from '@/shared/islamic/geometric-pattern';
import { Container } from '@/shared/layout/container';
import { Eyebrow } from '@/shared/layout/section';
import { Enter } from '@/shared/motion/enter';
import { SiteFooter } from '@/shared/layout/site-footer';
import { Suspense } from 'react';

import { HeaderAccount, HeaderAccountSkeleton } from '@/features/auth/components/header-account';
import { SiteHeader } from '@/shared/layout/site-header';
import { Button } from '@/shared/ui/button';

export const metadata: Metadata = {
  title: 'Not permitted',
  robots: { index: false, follow: false },
};

/**
 * Reached by a *rewrite* from proxy.ts, not a redirect — the original URL stays
 * in the address bar so the user can see what they tried to open, and there is
 * no redirect loop for a signed-in user who simply lacks the role.
 */
export default function ForbiddenPage() {
  return (
    <>
      <SiteHeader
        account={
          <Suspense fallback={<HeaderAccountSkeleton />}>
            <HeaderAccount />
          </Suspense>
        }
      />
      <main id="main" className="bg-dawn relative flex flex-1 items-center overflow-hidden">
        {/* Zone 2: a plane behind display text, so the quiet tier, vignetted
            to nothing under the copy (ADR-007). */}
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
