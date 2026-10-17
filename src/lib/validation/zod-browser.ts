import { z } from 'zod';

/**
 * Zod in the browser runs **jitless**.
 *
 * Zod v4 compiles object parsers with `new Function` when it can, and finds out
 * whether it can by trying `new Function("")` inside a try/catch. Our CSP has no
 * `'unsafe-eval'` in production (ADR-002), so the probe throws — harmlessly —
 * but the browser still files a `securitypolicyviolation` report for it, on
 * every page whose client code parses anything. Zod's own source notes this and
 * offers `jitless` to skip the probe.
 *
 * Browser-only: on the server there is no CSP on our own code and the JIT is
 * worth keeping. Client components are also rendered on the server, so the
 * guard matters — this module runs in both places.
 *
 * Side-effect import: `import '@/lib/validation/zod-browser'` in any client
 * module that calls `parse`/`safeParse`.
 */
if (typeof window !== 'undefined') {
  z.config({ jitless: true });
}
