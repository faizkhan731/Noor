import { TEST_TURNSTILE_SITE_KEY } from '../../playwright.config';
import {
  clearRateLimits,
  deleteAllE2eEnquiries,
  deleteE2eModerationRows,
  deleteRequests,
} from './support/db';

/**
 * Preconditions the whole run depends on.
 *
 * All three are about making the suite **re-runnable**. A test suite that passes
 * once and then locks itself out is worse than no suite, because the second
 * failure looks like a regression.
 */
export default async function globalSetup() {
  await assertTurnstileBuiltIn();
  await clearRateLimits();

  // Enquiries a previous run left behind would trip `createBooking`'s
  // once-per-scholar-per-service-per-day rule and make every sending spec fail
  // on the second run of the day. The specs clean up after themselves too; this
  // catches whatever an interrupted run did not.
  await deleteAllE2eEnquiries();

  // Requests a previous run of 13-requests-board left behind. Not a re-run
  // blocker, but every one of them notified the matching scholars.
  await deleteRequests('e2e-');

  // Reports and contact messages do not block a re-run, but they do pile up in a
  // staff queue that a developer is then trained to ignore.
  await deleteE2eModerationRows();
}

/**
 * Refuse to run against a server that was built without the Turnstile site key.
 *
 * `reuseExistingServer` is on locally, so a `pnpm start` someone left running
 * gets adopted silently. If that build had no `NEXT_PUBLIC_TURNSTILE_SITE_KEY`,
 * the client renders no widget and sends no token while the server — which reads
 * its secret at runtime — still demands one. Every sign-in then fails with "We
 * could not verify that you are human", which reads as a Cloudflare or network
 * problem and is neither.
 *
 * The site key is inlined into the client bundle, so its presence in the login
 * page's own payload is the honest check: it is exactly what the browser will
 * see.
 */
async function assertTurnstileBuiltIn() {
  const base = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${process.env.E2E_PORT ?? 3100}`;

  let html: string;
  try {
    html = await fetch(`${base}/login`).then((r) => r.text());
  } catch {
    // No server yet — Playwright is about to start one with the right env.
    // `webServer.url` is the readiness gate, not this.
    return;
  }

  // The key may sit in the HTML or in a chunk the page pulls in; check both.
  if (html.includes(TEST_TURNSTILE_SITE_KEY)) return;

  const chunks = [...html.matchAll(/src="(\/_next\/static\/[^"]+\.js)"/g)].map((m) => m[1]);
  for (const chunk of chunks) {
    const body = await fetch(`${base}${chunk}`).then((r) => r.text());
    if (body.includes(TEST_TURNSTILE_SITE_KEY)) return;
  }

  throw new Error(
    `The server at ${base} was built without NEXT_PUBLIC_TURNSTILE_SITE_KEY.\n` +
      `Sign-in would fail with "We could not verify that you are human", because the\n` +
      `client sends no Turnstile token while the server still requires one.\n\n` +
      `This is almost always a stale \`pnpm start\` being reused. Stop it and let\n` +
      `Playwright build and start its own server, or rebuild with:\n` +
      `  NEXT_PUBLIC_TURNSTILE_SITE_KEY=${TEST_TURNSTILE_SITE_KEY} pnpm build`,
  );
}
