'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/**
 * Client navigation that cannot silently do nothing.
 *
 * **See `docs/adr/005-resilient-client-navigation.md`** — this mitigates a
 * framework symptom rather than removing its cause, and the ADR says how to tell
 * whether it is still needed after a Next upgrade. Do not simplify it away
 * without re-running the probe recorded there.
 *
 * ## The defect this exists for
 *
 * On Next 16.2.12 (React 19.2.4, `cacheComponents: true`) a navigation started
 * **programmatically** — `router.push`, `router.replace`, `router.refresh` —
 * intermittently never commits. Measured against a production build with a
 * 100-iteration probe on `/scholars`:
 *
 * | navigation                                   | stalled |
 * | -------------------------------------------- | ------- |
 * | `router.push` from a filter checkbox          | 18/100  |
 * | `router.push` from the sort `<select>`        |  7/60   |
 * | `<Link>` click, header, different route       |  0/40   |
 * | `<Link>` click, result card                   |  0/40   |
 * | `<Link>` click, **same route**, new search    |  0/60   |
 *
 * When it stalls it stalls for ever, and it is completely silent:
 * `document.visibilityState` is `visible`, `requestAnimationFrame` fires, the
 * pending-reveal queue (`$RB`) is empty, the console is clean, and the RSC
 * response for the navigation has already arrived **complete and byte-identical
 * to the successful case** (43 KB in 15–25 ms). The data is in the browser; the
 * router simply never applies it, so `history.pushState` never runs and the page
 * keeps rendering the previous state.
 *
 * Three shipped symptoms trace to it, all previously written off as flakes:
 * the filter that does not apply (`01-discover-and-enquire`, `reveal`), the
 * scholar-facing Accept that leaves the button disabled with no error
 * (`03-enquiry-lifecycle`, PRD TS-1 — the most important transition in the
 * product), and the `/admin/audit` link that would not navigate in M9, which was
 * worked around with plain anchors without the class being recognised.
 *
 * Ruled out by measurement, so that nobody re-runs these: prefetch volume (the
 * page was taken from 52 speculative `_rsc` requests to 0 and the rate did not
 * move), a component-owned `useTransition` wrapper (removing it made no
 * difference), the unpainted-tab `requestAnimationFrame` trap of the withdrawn
 * ADR-003, a truncated or aborted response, a server-side hang, and rate
 * limiting.
 *
 * ## What this does about it
 *
 * It gives every programmatic navigation a deadline. If the URL has not moved by
 * then, it finishes the job as a document navigation — which is exactly what the
 * same control does with JavaScript unavailable: the filter panel is a real
 * `<form method="get">`, sort is a real link, and a booking page re-read from the
 * server shows the same thing. So the fallback is not a retry of something
 * uncertain; it is the unenhanced path the page already supports.
 *
 * The deadline is deliberately far longer than a real navigation (measured at
 * 40–80 ms locally) so that a slow connection is never mistaken for the defect.
 * The fallback also refuses to fire if the URL moved somewhere else in the
 * meantime — the user got where they were going by another route, and yanking
 * them back would be worse than the bug.
 */
const NAVIGATION_DEADLINE_MS = 3_000;

/**
 * The backstop for a post-mutation refresh: a write, then a re-render of the
 * page. It only fires on its own when the arrival of the refresh payload could
 * not be observed — see `COMMIT_GRACE_MS`, which is what normally decides.
 */
const REFRESH_DEADLINE_MS = 6_000;

/**
 * How long the router gets to commit a refresh payload **that has already
 * arrived** before the page is reloaded instead.
 *
 * The stall is not a slow network: the RSC response for the refresh lands
 * complete — on `/admin/users` at ~250 ms after the click — and React then never
 * commits it. Measured against an isolated production build, Suspend/Restore on
 * the full `/admin/users` list stalled on 17 of 20 attempts, and each one waited
 * out the whole 6 s deadline before the reload: the result appeared at
 * 6.85–7.69 s, for a write that had committed in ~150 ms. Counting from the
 * payload's arrival rather than from the click separates the two cases a flat
 * deadline cannot: on a slow connection the clock does not start until the
 * bytes are here, so slowness is never mistaken for the stall; once they are
 * here, a commit that is going to happen happens within one render — measured
 * at 1–2 ms after the payload's `responseEnd` on every successful refresh of the
 * scholar's publish toggle (7 of 7) — so waiting six seconds buys nothing. 500 ms
 * leaves two orders of magnitude for a slow phone rendering a large page; a
 * false positive costs one document load, which is the unenhanced path the page
 * supports anyway. Before/after figures are in ADR-005's second amendment.
 */
const COMMIT_GRACE_MS = 500;

function absolute(href: string): string {
  return new URL(href, window.location.href).href;
}

export function useResilientRouter() {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  const arm = useCallback((href: string, fallback: (target: string) => void) => {
    if (timer.current !== null) clearTimeout(timer.current);

    const target = absolute(href);
    const from = window.location.href;

    timer.current = setTimeout(() => {
      timer.current = null;
      // Landed, or the reader went somewhere else entirely. Either way this is
      // not the stall, and forcing a document load would be the rude answer.
      if (window.location.href !== from || window.location.href === target) return;
      fallback(target);
    }, NAVIGATION_DEADLINE_MS);
  }, []);

  return useMemo(
    () => ({
      push(href: string, options?: { scroll?: boolean }) {
        router.push(href, options);
        arm(href, (target) => window.location.assign(target));
      },
      replace(href: string, options?: { scroll?: boolean }) {
        router.replace(href, options);
        arm(href, (target) => window.location.replace(target));
      },
    }),
    [router, arm],
  );
}

/**
 * Is this resource-timing entry the RSC payload of a refresh of `path`, started
 * at or after `since`? A refresh re-fetches the current route with an `_rsc`
 * cache-busting parameter; a server action POSTs to the bare URL and a prefetch
 * started earlier is excluded by the start time.
 */
function isRefreshPayload(entry: PerformanceEntry, path: string, since: number): boolean {
  if (entry.startTime < since) return false;
  try {
    const url = new URL(entry.name, window.location.href);
    return (
      url.origin === window.location.origin && url.pathname === path && url.searchParams.has('_rsc')
    );
  } catch {
    return false;
  }
}

/**
 * `router.refresh()` for the "I just wrote something, show me the result" case.
 *
 * There is no URL change to watch here, so the caller passes `settled` — a value
 * from the **server-rendered props** that is guaranteed to differ once the
 * refresh has landed (a booking's status, a review's reply, a row count). When it
 * changes, the refresh worked and the watchdog stands down. When it does not
 * change in time, the page is reloaded, because the alternative is what PRD TS-1
 * actually shipped: a scholar looking at "Awaiting reply" and a disabled Accept
 * button, on an enquiry the database accepted seconds ago.
 *
 * "In time" is `COMMIT_GRACE_MS` **after the refresh payload has arrived**, read
 * from the browser's own resource timing, with `REFRESH_DEADLINE_MS` from the
 * click as the backstop for a browser that does not report it. A flat six
 * seconds from the click made every stalled admin action take ~7 s to show,
 * although its data had been sitting in the browser since the first 250 ms.
 *
 * `pending` is deliberately derived from the same signal rather than from
 * `useTransition`. Tying a control's disabled state to a router transition is how
 * the Accept button came to be disabled for ever: the mutation had succeeded and
 * only the navigation was stuck.
 */
export function useResilientRefresh(settled: unknown): {
  pending: boolean;
  refresh: () => void;
} {
  const router = useRouter();

  // The value `settled` had when the refresh was asked for, and when it was
  // asked for. Pending is *derived* from it rather than cleared in an effect: a
  // refresh is outstanding exactly while the server-rendered value is still the
  // one we already had.
  const [before, setBefore] = useState<{ value: unknown; at: number } | null>(null);
  const pending = before !== null && Object.is(before.value, settled);
  const startedAt = pending ? before.at : null;

  useEffect(() => {
    if (startedAt === null) return;

    const reload = () => window.location.reload();
    const backstop = setTimeout(reload, REFRESH_DEADLINE_MS);
    let grace: ReturnType<typeof setTimeout> | null = null;
    let observer: PerformanceObserver | null = null;

    const path = window.location.pathname;
    const seen = (entries: PerformanceEntryList) => {
      if (grace !== null) return;
      if (entries.some((e) => isRefreshPayload(e, path, startedAt))) {
        grace = setTimeout(reload, COMMIT_GRACE_MS);
      }
    };

    if (typeof PerformanceObserver !== 'undefined') {
      try {
        observer = new PerformanceObserver((list) => seen(list.getEntries()));
        // `buffered`, because the payload can land before this effect runs.
        observer.observe({ type: 'resource', buffered: true });
      } catch {
        // No resource timing: the backstop alone decides, as it always did.
        observer = null;
      }
    }

    return () => {
      clearTimeout(backstop);
      if (grace !== null) clearTimeout(grace);
      observer?.disconnect();
    };
  }, [startedAt]);

  const refresh = useCallback(() => {
    setBefore({ value: settled, at: performance.now() });
    router.refresh();
  }, [router, settled]);

  return { pending, refresh };
}
