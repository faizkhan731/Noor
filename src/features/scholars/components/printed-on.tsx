'use client';

import { useNow } from '@/shared/hooks/use-now';

/**
 * The date this copy was printed.
 *
 * Client-side, because `new Date()` during a cached server render would be
 * baked into the cache entry and every reader for the next hour would be told
 * the same, increasingly wrong, date. `useNow` returns `null` on the server, so
 * nothing renders until hydration and there is no mismatch.
 */
export function PrintedOn() {
  const now = useNow(60 * 60 * 1000);
  if (now === null) return null;

  return (
    <span>
      printed{' '}
      <time dateTime={new Date(now).toISOString().slice(0, 10)}>
        {new Date(now).toISOString().slice(0, 10)}
      </time>
    </span>
  );
}
