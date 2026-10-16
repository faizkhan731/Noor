'use client';

import { useEffect } from 'react';

import { ErrorState } from '@/shared/feedback/error-state';

/**
 * Boundary for every signed-in route.
 *
 * Content-only and `compact`: this renders *inside* `DashboardShell`, because an
 * `error.tsx` does not wrap the layout in its own segment. So the header, the
 * sidebar and its counts all survive — the user keeps their navigation and can
 * step sideways to a page that works, instead of being dropped on a full-page
 * error with nothing but a link home.
 */
export default function DashboardError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error('[error boundary: dashboard]', error);
  }, [error]);

  return (
    <ErrorState
      compact
      error={error}
      retry={unstable_retry}
      title="This page could not be loaded"
      description="Your account and anything you had already saved are unaffected. Try again, or pick another page from the menu."
      homeHref="/dashboard"
      homeLabel="Back to dashboard"
    />
  );
}
