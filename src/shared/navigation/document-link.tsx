import type { AnchorHTMLAttributes } from 'react';

/**
 * A link that is a **document navigation**, on purpose — for same-page filter
 * links into a large list (filter tabs, "Clear", "Older").
 *
 * ADR-005 recorded `<Link>` as immune to the Next 16.2.12 non-committing
 * navigation. That does not hold for a same-route, search-param-only `<Link>` into
 * a larger render, which is the shape of every filter tab in the admin console.
 * Measured against an isolated production build, 10 clicks per tab:
 *
 * | tab                         | `<Link>` stalled | deadline fallback | `<a>` |
 * | --------------------------- | ---------------- | ----------------- | ----- |
 * | `/admin/users` Everyone     | 9–10 / 10        | lands at ~3.2 s   | 0.3 s |
 * | `/admin/users` Teachers     | 4 / 10           |                   |       |
 * | `/admin/scholars` All       | 8–9 / 10         | lands at ~3.2 s   | 0.3 s |
 * | `/admin/scholars` Listed    | 5–7 / 10         |                   |       |
 * | tabs into a 0–1 row list    | 0 / 10           |                   |       |
 *
 * Instrumented inside Next's client router, a stalled click fetches the payload,
 * writes it into the navigation task (`finishNavigationTask` exits 0, nothing
 * swallowed) and returns the new router state — and React never commits it, so
 * `pushState` never runs. Prefetch is not the cause (disabling it changed
 * nothing). It is the size threshold the `/admin/audit` "Clear" anchor recorded in
 * M9.
 *
 * ADR-005's deadline (`useResilientRouter`) was tried here first and does make
 * every click land — but the stall is near-certain for the full list, so the most
 * common tab cost a 3.2 s wait every time, against 0.3 s for a document load.
 * A router that is not involved cannot swallow the navigation, and this is what
 * the link does with JavaScript unavailable anyway; the search box beside every
 * one of these tab strips is already a native GET form.
 *
 * Use it only for links that change the search params of the page they are on.
 * A cross-route `<Link>` has not been seen to stall and stays a `<Link>`.
 * Server-safe: no client JavaScript at all.
 */
export function DocumentLink(props: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return <a {...props} />;
}
