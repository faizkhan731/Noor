/**
 * Content-Security-Policy.
 *
 * Pure string building, no request object, so the policy can be asserted in unit
 * tests rather than by squinting at a header in a browser.
 *
 * **There is no nonce, and that is a decision rather than an omission** — see
 * `docs/adr/002-csp-without-nonces.md`. Next's own guidance is that nonces
 * require dynamic rendering; this app is built on Cache Components, where the
 * HTML (and therefore every `<script>` tag in it) is produced at build time. A
 * per-request nonce cannot be stamped into a prerendered shell, so adopting one
 * would mean giving up static rendering on every route. `'unsafe-inline'` in
 * `script-src` is the price of keeping it.
 *
 * What this policy still buys, with `'unsafe-inline'` present:
 *
 *   - no script may be loaded from an origin we did not name;
 *   - no form may post anywhere but our own origin (`form-action`);
 *   - no `<base>` injection can re-root every relative URL (`base-uri`);
 *   - the page cannot be framed, so it cannot be clickjacked (`frame-ancestors`);
 *   - no plugin content at all (`object-src 'none'`);
 *   - XHR/fetch/WebSocket can only reach us, Supabase and the AlAdhan prayer-times
 *     API (`connect-src`), which is the directive that turns a data-exfiltration
 *     bug into a blocked request. AlAdhan is there for one read-only GET of public
 *     data from the prayer widget — ADR-011.
 *
 * What it does not buy: protection against injected *inline* script. That gap is
 * covered by the fact that the only `dangerouslySetInnerHTML` in the codebase is
 * JSON-LD, escaped by `jsonLdScript()` and tested in `tests/unit/json-ld.test.ts`.
 */

export type CspOptions = {
  /** Origin of the Supabase project — REST, auth, storage and realtime. */
  supabaseUrl?: string | undefined;
  /** Development needs `'unsafe-eval'`; React uses eval for error stacks. */
  isDev?: boolean;
  /**
   * Whether the Turnstile widget is configured and will actually render.
   *
   * Gated rather than always-on: the widget needs a third-party script origin
   * and a frame, and a deployment with no site key should not carry permissions
   * for a thing it never loads. ADR-002 named this as the follow-up.
   */
  turnstile?: boolean;
  /**
   * Whether the site is actually served over TLS.
   *
   * Gates `upgrade-insecure-requests`, which is meaningless on an `http://` origin —
   * there is no secure version to upgrade *to* — and actively harmful there: the
   * browser rewrites same-origin subresource and prefetch URLs to `https://`, the
   * plain-HTTP server cannot answer them, and every one fails with
   * `ERR_SSL_PROTOCOL_ERROR`. That is not hypothetical; it is what a production
   * build served locally over HTTP does, which is exactly how the E2E suite and any
   * `pnpm start` smoke test run. Next's prefetch of the primary call to action on
   * `/join` failed that way.
   *
   * Production is always TLS — `instrumentation.ts` refuses to boot otherwise — so
   * this changes nothing about a deployed policy and removes a class of local false
   * alarms that look like application bugs.
   */
  secureOrigin?: boolean;
};

/** Serves both the challenge script and the iframe it opens. */
const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';

/**
 * The prayer widget's one third-party fetch (ADR-011). The exact origin, never a
 * wildcard or a parent domain: the widget's inputs are the visitor's own city,
 * method and madhab, held in localStorage, so the request has to be made from
 * the browser. No key, no cookies (`credentials: 'omit'`), public data.
 *
 * Duplicated as `ALADHAN_ORIGIN` in `features/islamic/prayer/aladhan.ts` rather
 * than imported: `lib/` may not import from `features/`. `csp.test.ts` pins the
 * two together.
 */
export const ALADHAN_ORIGIN = 'https://api.aladhan.com';

/** `https://abc.supabase.co` → `wss://abc.supabase.co`, for the realtime socket. */
function websocketOrigin(httpOrigin: string): string {
  return httpOrigin.replace(/^http/, 'ws');
}

export function buildCsp({
  supabaseUrl,
  isDev = false,
  turnstile = false,
  secureOrigin = true,
}: CspOptions = {}): string {
  // A malformed or absent URL must not silently widen the policy to `*`. An
  // empty list is the safe failure: the app breaks loudly in staging rather than
  // shipping a policy that permits every origin.
  let supabaseOrigin = '';
  if (supabaseUrl) {
    try {
      supabaseOrigin = new URL(supabaseUrl).origin;
    } catch {
      supabaseOrigin = '';
    }
  }

  const connect = [
    "'self'",
    supabaseOrigin,
    supabaseOrigin && websocketOrigin(supabaseOrigin),
    ALADHAN_ORIGIN,
  ]
    .filter(Boolean)
    .join(' ');

  // Avatars and documents are served from Supabase storage; `data:` covers the
  // inlined SVG masks the arches and geometric patterns are built from.
  const img = ["'self'", 'data:', 'blob:', supabaseOrigin].filter(Boolean).join(' ');

  const directives: Array<[string, string]> = [
    ['default-src', "'self'"],
    // See the note above: 'unsafe-inline' is load-bearing for Next's bootstrap
    // and Flight payload scripts, which are inline and prerendered.
    [
      'script-src',
      ["'self'", "'unsafe-inline'", isDev ? "'unsafe-eval'" : '', turnstile ? TURNSTILE_ORIGIN : '']
        .filter(Boolean)
        .join(' '),
    ],
    // Tailwind ships as a stylesheet, but Next inlines critical CSS and React
    // sets style attributes during hydration.
    ['style-src', "'self' 'unsafe-inline'"],
    ['img-src', img],
    // next/font self-hosts; nothing should be reaching out for a webfont.
    ['font-src', "'self'"],
    ['connect-src', connect],
    ['media-src', "'self'"],
    // No Flash, no Java, no <embed>. Nothing in this app uses them.
    ['object-src', "'none'"],
    ['base-uri', "'self'"],
    // A form that posts elsewhere is a credential-harvesting bug, not a feature.
    ['form-action', "'self'"],
    // Clickjacking. Duplicates X-Frame-Options in next.config.ts deliberately:
    // frame-ancestors is the modern directive, XFO the fallback for old agents.
    ['frame-ancestors', "'none'"],
    // The video intro is a facade — it renders a poster and links out rather
    // than embedding, so the only third-party frame we ever permit is the
    // Turnstile challenge, and only when it is configured.
    ['frame-src', turnstile ? TURNSTILE_ORIGIN : "'none'"],
    ['worker-src', "'self' blob:"],
    ['manifest-src', "'self'"],
  ];

  const seen = new Set<string>();
  const parts = directives
    .filter(([name]) => (seen.has(name) ? false : (seen.add(name), true)))
    .map(([name, value]) => `${name} ${value}`);

  // Only on an origin that has a secure version to upgrade to. See `secureOrigin`:
  // on plain HTTP this directive turns every same-origin prefetch into
  // ERR_SSL_PROTOCOL_ERROR, and it buys nothing.
  if (!isDev && secureOrigin) parts.push('upgrade-insecure-requests');

  return parts.join('; ');
}
