import type { Metadata } from 'next';
import { Suspense } from 'react';

import { LoginForm } from '@/features/auth/components/login-form';
import { Skeleton } from '@/shared/ui/skeleton';

export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Sign in to Noor with a code sent to your email or phone, or your Google account.',
  robots: { index: false, follow: false },
};

/**
 * Nothing here awaits `searchParams`.
 *
 * It used to: an async `LoginContent` read `next` and `error` on the server
 * inside this boundary, which made the whole route dynamic. Reading them on the
 * client instead keeps the page a static shell — `next build` reports it as
 * `○ Static` rather than `◐ Partial Prerender`.
 *
 * The boundary stays, because `LoginForm` calls `useSearchParams()` and that
 * requires one.
 *
 * (This was originally changed to work around what looked like a framework
 * hydration bug. There wasn't one — ADR-003 is withdrawn, the symptom was a
 * measurement artefact. The shape is kept because the static shell is a real
 * benefit on its own.)
 */
export default function LoginPage() {
  return (
    <Suspense
      fallback={
        // Mirrors the form's geometry — overline, title, lede, Google, divider,
        // channel switch, field, submit — so nothing shifts when it resolves.
        <div className="flex flex-col gap-6" aria-hidden="true">
          <div className="flex flex-col items-center gap-3">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-9 w-56" />
            <Skeleton className="h-4 w-full max-w-xs" />
          </div>
          <Skeleton className="h-13 w-full rounded-lg" />
          <Skeleton className="mx-auto h-3 w-24" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-12 w-full rounded-lg" />
          </div>
          <Skeleton className="h-13 w-full rounded-lg" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
