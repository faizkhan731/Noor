'use client';

import { useSyncExternalStore } from 'react';

/**
 * A ticking clock, as an external store.
 *
 * `useSyncExternalStore` rather than `useState` + `useEffect`, for two reasons:
 * the server snapshot is explicitly `null`, so a time-dependent component
 * renders nothing on the server and cannot cause a hydration mismatch; and
 * setting state synchronously inside an effect causes a cascading render, which
 * React's lint correctly complains about.
 *
 * Subscribers on the same interval share one timer.
 */
const stores = new Map<number, { subscribe: (cb: () => void) => () => void; get: () => number }>();

function storeFor(intervalMs: number) {
  const existing = stores.get(intervalMs);
  if (existing) return existing;

  let listeners: (() => void)[] = [];
  let timer: ReturnType<typeof setInterval> | null = null;
  // The snapshot must be referentially stable between ticks, or every render of
  // any subscriber would be treated as a change.
  let snapshot = Date.now();

  const store = {
    subscribe(cb: () => void) {
      listeners.push(cb);
      if (!timer) {
        timer = setInterval(() => {
          snapshot = Date.now();
          for (const l of listeners) l();
        }, intervalMs);
      }
      return () => {
        listeners = listeners.filter((l) => l !== cb);
        if (listeners.length === 0 && timer) {
          clearInterval(timer);
          timer = null;
        }
      };
    },
    get: () => snapshot,
  };

  stores.set(intervalMs, store);
  return store;
}

/** Milliseconds since epoch on the client; `null` during server render. */
export function useNow(intervalMs = 30_000): number | null {
  const store = storeFor(intervalMs);
  return useSyncExternalStore(
    store.subscribe,
    store.get,
    // Server snapshot: nothing time-dependent renders until hydration.
    () => null,
  );
}
