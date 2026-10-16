import Link from 'next/link';
import { LayoutDashboard, LogOut } from 'lucide-react';

import { roleHome } from '@/lib/auth/redirect';
import { getSessionContext } from '@/lib/auth/session';
import { Button } from '@/shared/ui/button';

import { signOut } from '../actions';

/**
 * The auth corner of the header: sign-in buttons, or the account controls.
 *
 * A server component in a Suspense slot, exactly like `HeaderNotifications`, and
 * for the same reason — `SiteHeader` is a client component (scroll transition,
 * mobile disclosure) and a client component cannot read the session. It used to
 * hardcode "Log in" and "Become a scholar", so a signed-in admin saw signed-out
 * chrome on every page while the pages themselves correctly gated them in.
 *
 * The whole auth area lives in this slot rather than only the signed-in half.
 * Rendering both states and hiding one would put "Log in" in the DOM for a
 * signed-in user, which is the `display:none` trap this codebase keeps falling
 * into: it greps clean, it reads fine to a screen reader that ignores the
 * hiding, and it is wrong. One state is rendered, or the other.
 */
export async function HeaderAccount() {
  const ctx = await getSessionContext();

  if (!ctx) {
    return (
      <>
        {/*
          `prefetch={false}` on both, like the rest of the header chrome.
          Measured: these two links alone accounted for **eleven** `_rsc`
          requests on every public page view — six for `/login`, five for
          `/join` — because Next 16's segment cache fetches each segment
          separately. That is a background render of two whole pages on every
          page a signed-out visitor looks at, for a click most of them never
          make. See `shared/layout/nav-prefetch.ts`.
        */}
        <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
          <Link href="/login" prefetch={false}>
            Log in
          </Link>
        </Button>
        {/* `/join`, not `/become-a-scholar`: the header serves both audiences,
            and half the people who click here want to hire, not teach. The
            scholar funnel keeps its own dedicated landing page. */}
        <Button asChild size="sm" className="hidden sm:inline-flex">
          <Link href="/join" prefetch={false}>
            Create account
          </Link>
        </Button>
      </>
    );
  }

  const home = roleHome(ctx.role);
  const label = ctx.onboarded ? 'Dashboard' : 'Finish setting up';
  const href = ctx.onboarded ? home : '/onboarding/role';

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
        {/* Authenticated, per-user, uncacheable destination — prefetching it is
            server work for a navigation nobody has made, and the result is stale
            by the time it is used. Same reasoning as the dashboard rail. */}
        <Link href={href} prefetch={false}>
          <LayoutDashboard aria-hidden="true" />
          {label}
        </Link>
      </Button>

      {/* A real form posting a server action, not a link: signing out is a
          mutation, and a GET that ends a session is a CSRF hole. It also means
          this works with JavaScript unavailable. */}
      <form action={signOut}>
        <Button type="submit" variant="outline" size="sm" className="hidden sm:inline-flex">
          <LogOut aria-hidden="true" />
          Sign out
        </Button>
      </form>
    </>
  );
}

/**
 * Occupies the same space as whichever state resolves.
 *
 * Not `fallback={null}`: a boundary that collapses to nothing shifts the header
 * the moment it resolves, and if it ever fails to resolve there is no gap to
 * notice — no skeleton, no error, just a header that quietly lost its buttons.
 */
export function HeaderAccountSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="hidden h-8 w-[13.5rem] animate-pulse rounded-lg bg-surface-sunken sm:block"
    />
  );
}
