import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE_URL = `http://127.0.0.1:${PORT}`;

/**
 * Cloudflare's published test pair: this site key always issues a token and this
 * secret always accepts one. Exported so `global-setup.ts` can check that the
 * server under test was actually built with them.
 */
export const TEST_TURNSTILE_SITE_KEY = '1x00000000000000000000AA';
export const TEST_TURNSTILE_SECRET_KEY = '1x0000000000000000000000000000000AA';

/**
 * End-to-end configuration.
 *
 * **Runs against a production build, not `next dev`.** That is deliberate and it
 * is the more useful choice here: M7 found two home-page sections that were
 * missing in production and present in development, because Cache Components,
 * PPR and the streaming of Suspense boundaries only behave their real way in a
 * built app. A dev-server E2E suite would have been green through all of it.
 *
 * `NOOR_ALLOW_INSECURE_ENV=1` because `next start` sets NODE_ENV=production, and
 * the M8 boot check would otherwise refuse to start against a local Supabase
 * stack with an http:// site URL. The escape hatch exists for exactly this.
 */
export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  // Journeys touch shared seeded rows — a booking accepted by one test would be
  // visible to another. Correctness over wall-clock; the suite is small.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  timeout: 60_000,
  expect: { timeout: 10_000 },

  use: {
    baseURL: BASE_URL,
    // Kept only for failures: a trace per passing test makes the artefact
    // enormous and nobody opens them.
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },

  projects: [
    // Signs in once per role and writes the storage state the rest reuse.
    // Without this every spec would pay the OTP round trip again.
    { name: 'setup', testMatch: /auth\.setup\.ts/ },

    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['setup'],
    },
  ],

  webServer: {
    /*
     * Builds as well as starts, and both steps get the same environment.
     *
     * `NEXT_PUBLIC_*` is inlined into the client bundle by `next build`, not read
     * at runtime. Setting the site key only on `next start` therefore produces a
     * split brain that is very hard to read from the outside: the *server* sees
     * the key and demands a Turnstile token, while the *client* was compiled
     * without it, renders no widget and sends none. Every sign-in then fails with
     * "We could not verify that you are human" — a message that points at
     * Cloudflare when the actual fault is the build. That cost a full debugging
     * pass; the fix is that there is now only one place the keys are set.
     *
     * The keys are Cloudflare's published "always passes" pair, which is not a
     * bypass: the widget really renders, really issues a token, and the server
     * really verifies it. Turnstile fails closed, so a production build without a
     * secret rejects every public write including sign-in — the suite should
     * exercise that path rather than step around it.
     */
    command: 'pnpm build && pnpm start',
    env: {
      NOOR_ALLOW_INSECURE_ENV: '1',
      PORT: String(PORT),
      TURNSTILE_SECRET_KEY: TEST_TURNSTILE_SECRET_KEY,
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: TEST_TURNSTILE_SITE_KEY,
    },
    url: BASE_URL,
    // Locally this avoids a rebuild per run. It also means a server someone
    // started by hand gets reused — including one built without the keys above,
    // which fails in exactly the confusing way described. `global-setup.ts`
    // checks for that and says so plainly.
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
