'use client';

import { useEffect } from 'react';

import { ErrorState } from '@/shared/feedback/error-state';

/**
 * Boundary for the staff console.
 *
 * Separate from the dashboard's only for the copy: the audience is internal, and
 * "nothing has been lost" is the wrong reassurance for someone who was halfway
 * through adjudicating a verification. Say what is actually guaranteed — no
 * decision is recorded until the RPC commits it (migration 0016) — so a staff
 * member knows whether to redo the review or check whether it went through.
 */
export default function AdminError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error('[error boundary: admin]', error);
  }, [error]);

  return (
    <ErrorState
      compact
      error={error}
      retry={unstable_retry}
      title="This console page could not be loaded"
      description="No decision is recorded unless it committed in the database, so nothing here has been half-applied. Retry, and quote the reference if it persists."
      homeHref="/admin"
      homeLabel="Back to overview"
    />
  );
}
