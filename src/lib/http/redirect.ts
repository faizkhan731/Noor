import { NextResponse } from 'next/server';

/**
 * A redirect that keeps the visitor on the origin they arrived from.
 *
 * `NextResponse.redirect()` requires an **absolute** URL, so every caller has to
 * invent an origin — and the two things available to invent it from are both
 * unreliable in a Route Handler:
 *
 *   - `request.url` reports the server's own origin, not the public one. Measured:
 *     a request to `http://127.0.0.1:3100/signup` returned
 *     `location: http://localhost:3100/login?role=scholar`, and it kept saying
 *     `localhost` even when the request carried `Host: noor.example.com`.
 *   - `request.nextUrl.origin` is derived from the same place.
 *
 * Two things went wrong because of that, one visible and one latent:
 *
 *   1. **Link prefetching on the scholar funnel was blocked by our own CSP.** The
 *      primary call to action on `/join` and `/become-a-scholar` points at
 *      `/signup`, whose redirect crossed to a different host; with
 *      `upgrade-insecure-requests` in the policy the browser then upgraded it to
 *      `https://localhost:3100`, which `connect-src 'self'` correctly refused. The
 *      console said *"The action has been blocked"* on the most important
 *      conversion path in the marketing surface.
 *   2. **A redirect that can change origin is an open-redirect shape.** The OAuth
 *      callback re-validates `next` for exactly this reason; building the response
 *      against an inferred origin re-opened the door underneath that check.
 *
 * HTTP allows a relative `Location` (RFC 7231 §7.1.2) and the browser resolves it
 * against the request URL. So a relative redirect always lands on whatever origin
 * the visitor actually used, needs no host inference, and **cannot leave the site**
 * — the guarantee becomes structural rather than something a validator has to keep
 * enforcing. It is also what Next already emits for `proxy.ts`'s own redirects,
 * which is why the login gate never had this problem.
 */
export function relativeRedirect(pathAndQuery: string, status: 302 | 307 = 307): NextResponse {
  // A defensive floor, not the security boundary: callers pass values already
  // through `safeNext` / `optionalNext`. `//evil.example` is protocol-relative and
  // would leave the origin, so it is refused here too rather than trusted twice.
  const safe = pathAndQuery.startsWith('/') && !pathAndQuery.startsWith('//') ? pathAndQuery : '/';

  return new NextResponse(null, { status, headers: { Location: safe } });
}
