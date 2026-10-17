# ADR-002 — A Content-Security-Policy without nonces

**Status:** accepted (M8)
**Supersedes:** the aspirational comment in `next.config.ts` that claimed CSP was set per-request in
`proxy.ts`. It never was. Until M8 the application shipped **no `Content-Security-Policy` header at
all**, on any route.

## Context

Next's own guidance (`node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md`) is to
generate a fresh nonce per request in the proxy and put it in `script-src`. It also states the
constraint that decides this ADR:

> Every time a page is viewed, a fresh nonce should be generated. This means that you **must use
> dynamic rendering to add nonces**.

This application is built on Cache Components. Most routes are `◐ Partial Prerender`: their HTML —
including every `<script>` tag Next emits — is produced at build time and served from cache. A nonce
is a per-request value. There is nowhere to put it in a document that was written before the request
existed.

Adopting nonces therefore means making every route dynamic, which discards:

- the static shells and PPR that M1–M7 were built around;
- the LCP work (the hero was specifically rebuilt so the largest element paints from the shell);
- the caching architecture in ADR-001 and `docs/05-architecture.md`.

That is not a trade worth making for one directive, particularly given what the alternative still
achieves.

## Decision

Ship a single enforced policy on every response, with `script-src 'self' 'unsafe-inline'` and no
nonce. Built by `src/lib/security/csp.ts`, applied in `src/proxy.ts` — including to the redirects and
the `/403` rewrite the proxy itself produces, which never reach `next.config.ts`'s static headers.

## What this still buys

`'unsafe-inline'` disables exactly one protection: inline script injection. Everything else holds.

| directive                | what it stops                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------------- |
| `script-src 'self'`      | script loaded from **any** origin we did not name                                              |
| `connect-src`            | exfiltration — fetch/XHR/WebSocket can reach only us, Supabase and `api.aladhan.com` (ADR-011) |
| `form-action 'self'`     | a form rewritten to post credentials elsewhere                                                 |
| `base-uri 'self'`        | a `<base>` tag re-rooting every relative URL on the page                                       |
| `frame-ancestors 'none'` | clickjacking                                                                                   |
| `object-src 'none'`      | plugin content                                                                                 |
| `img-src` (no wildcard)  | pixel-based tracking and exfiltration via image URLs                                           |

A malformed or missing `NEXT_PUBLIC_SUPABASE_URL` yields an **empty** origin list rather than a
wildcard, so a misconfiguration fails closed and loudly instead of silently permitting every origin.
`tests/unit/csp.test.ts` pins that, and pins the absence of `'unsafe-eval'` in production.

## The gap, and what covers it

The residual risk is injected inline script. In this codebase that requires HTML injection, and
React escapes every interpolation. `dangerouslySetInnerHTML` appears in exactly five places, all of
them JSON-LD produced by `jsonLdScript()`, which escapes `<` to `<` — the only sequence that can
terminate a `<script type="application/ld+json">` block. `tests/unit/json-ld.test.ts` covers the
break-out attempts, including mixed-case `</ScRiPt>` which defeats a naive literal replace.

So the mitigation for the one thing CSP no longer catches is: **there is no HTML injection path**, and
that claim is tested rather than asserted.

## Verification

CSP was the M7 failure mode waiting to happen: blocked inline scripts leave React's Suspense
boundaries unresolved, and a boundary that never resolves renders as _nothing_ — no error, no gap.
That is precisely how two home-page sections were missing for four milestones. So this was checked in
a real browser rather than by reading the header: all four streamed sections visible via
`offsetParent`, the tree hydrated, the prayer widget live, and zero `securitypolicyviolation` events
across a page load and a client-side navigation.

## Known consequence: the accessibility audit

`script-src 'self'` blocks the cross-origin axe-core injection the audit had used since M7 — the
policy working exactly as intended, on our own tooling. axe is now copied to `public/__axe.js` for
the duration of an audit and served same-origin; the file is in the eslint ignore list, and the
procedure is in `AGENTS.md`.

## Revisiting this

Adopt nonces if Next gains a way to stamp one into a prerendered document, or if the routes that
matter most stop being statically rendered. Two smaller follow-ups are already known:

- ~~adding the Turnstile widget requires `https://challenges.cloudflare.com` in `script-src` **and**
  `frame-src`~~ — **done in M8.** Both origins are added, but only when
  `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set: a deployment that never renders the widget should not
  carry permissions for it. Verified by reading the header both ways, and
  `tests/unit/csp.test.ts` asserts that enabling it widens `script-src` and `frame-src` and
  **nothing else**;
- a `report-uri` / `report-to` endpoint would turn violations into telemetry instead of console noise.
  Worth doing when error tracking lands.
