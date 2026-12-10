import { expect, test } from '@playwright/test';

import { clearRateLimits } from './support/db';
import { ROLES, storageStateFor } from './support/roles';
import { signInThroughUi } from './support/sign-in';

/** The seeker-only account, named once so this file and `ROLES` cannot drift. */
const SEEKER_EMAIL = ROLES.find((r) => r.name === 'seeker')!.email;

/**
 * UF-5 — Auth at every entry point, and the access rules that hang off it.
 *
 * `auth.setup.ts` already proves a code can be requested, read and typed. What
 * it cannot prove is the surrounding contract, which is where the bugs have
 * been: that a protected route sends you to sign in *carrying where you were
 * going*, that a role you do not hold produces a page rather than a loop, and
 * that the three layers disagree in the safe direction.
 *
 * Recall the standing rule: `proxy.ts` is a convenience gate, `requireUser` /
 * `requireRole` guard the page, and RLS protects the data. Only the last is the
 * boundary. These tests therefore assert what a *user* experiences; the pgTAP
 * suite asserts that the boundary holds regardless.
 */

/** Every protected surface, with the role that legitimately reaches it. */
const PROTECTED = [
  { path: '/dashboard', allowed: 'scholar' },
  { path: '/dashboard/requests', allowed: 'scholar' },
  { path: '/dashboard/settings', allowed: 'scholar' },
  { path: '/admin', allowed: 'admin' },
  { path: '/admin/verification', allowed: 'admin' },
  { path: '/onboarding/role', allowed: 'seeker' },
] as const;

test.describe('UF-5 · signed out', () => {
  for (const { path } of PROTECTED) {
    test(`${path} sends a signed-out visitor to login with next`, async ({ page }) => {
      await page.goto(path);

      await expect(page).toHaveURL(/\/login/);

      // The destination has to survive, or sign-in dumps everyone on the home
      // page and the journey restarts. This is the single most-reported
      // annoyance in flows like this.
      const next = new URL(page.url()).searchParams.get('next');
      expect(next, `${path} lost the return destination`).toBeTruthy();
      expect(decodeURIComponent(next!)).toContain(path);

      // And the login form must be usable on arrival, not an inert shell.
      await expect(page.getByLabel(/email address/i)).toBeVisible();
      await expect(page.getByRole('button', { name: /email me a code/i })).toBeEnabled({
        timeout: 30_000,
      });
    });
  }

  /*
   * The string logic behind these — `isInternalPath` and `safeNext` — is covered
   * exhaustively and much more cheaply in `tests/unit/auth-redirect.test.ts`.
   * Repeating those cases here would be slower and no stronger, so what these
   * two assert is the thing a unit test cannot: that a real browser, handed a
   * hostile `next`, does not end up somewhere else.
   *
   * Note the query string is *not* expected to be scrubbed. Sanitisation happens
   * where the value is used, not by rewriting the URL, so asserting on the
   * address bar would be testing an implementation the product does not have.
   */
  test('a next pointing back at login does not start a redirect loop', async ({ page }) => {
    await page.goto('/login?next=%2Flogin');

    await expect(page.getByLabel(/email address/i)).toBeVisible();
    await expect(page).toHaveURL(/\/login/);

    // Still on the login page a moment later, and still only one entry deep —
    // a loop would show up as a stack of redirects, not a stable page.
    await page.waitForTimeout(1_000);
    await expect(page.getByLabel(/email address/i)).toBeVisible();
  });

  test('an off-site next never takes the browser off-site', async ({ page }) => {
    // An open redirect on a login page is a credential-phishing primitive: the
    // victim sees a genuine domain in the link and lands on the attacker's.
    const offSite: string[] = [];
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame() && !frame.url().startsWith('http://127.0.0.1')) {
        offSite.push(frame.url());
      }
    });

    await page.goto('/login?next=https%3A%2F%2Fexample.com%2Fphish');

    await expect(page.getByLabel(/email address/i)).toBeVisible();
    await page.waitForTimeout(1_000);

    expect(offSite, 'the login page navigated off-origin').toEqual([]);
    expect(new URL(page.url()).host).toBe('127.0.0.1:3100');
  });

  test('public pages stay public', async ({ page }) => {
    for (const path of ['/', '/scholars', '/about', '/safeguarding', '/faq']) {
      const res = await page.goto(path);
      expect(res?.status(), `${path} should be public`).toBeLessThan(400);
      await expect(page).not.toHaveURL(/\/login/);
    }
  });
});

test.describe('UF-5 · role separation', () => {
  test('a seeker is refused the admin area', async ({ browser }) => {
    const context = await browser.newContext({ storageState: storageStateFor('seeker') });
    const page = await context.newPage();

    try {
      for (const path of ['/admin', '/admin/verification', '/dashboard/opportunities']) {
        const res = await page.goto(path);

        // A real 403 (ADR-010), not a 200 that only *looks* like a refusal — and
        // at the URL the seeker asked for: the proxy rewrites, it does not redirect.
        expect(res?.status(), `${path} answered ${res?.status()}, not 403`).toBe(403);
        expect(new URL(page.url()).pathname).toBe(path);

        // 403 as a *page*, with a way out — not a redirect loop and not a
        // blank screen.
        await expect(
          page.getByRole('heading', { level: 1, name: /don.t have access/i }),
          `${path} did not refuse a seeker with the 403 page`,
        ).toBeVisible();
      }
    } finally {
      await context.close();
    }
  });

  test('a record the seeker cannot see answers 404, not a 200 not-found page', async ({
    browser,
  }) => {
    const context = await browser.newContext({ storageState: storageStateFor('seeker') });
    const page = await context.newPage();
    const nil = '00000000-0000-4000-8000-000000000000';

    try {
      // A uuid that matches no row, and an id that cannot be one. The proxy asks
      // the database the page's own question under the same RLS before rendering,
      // because once the dashboard shell streams a status can no longer be set
      // (ADR-010).
      for (const path of [
        `/dashboard/requests/${nil}`,
        `/dashboard/my-requests/${nil}`,
        `/dashboard/messages/${nil}`,
        '/dashboard/requests/not-a-uuid',
      ]) {
        const res = await page.goto(path);
        expect(res?.status(), `${path} answered ${res?.status()}, not 404`).toBe(404);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        expect(res?.headers()['x-robots-tag']).toContain('noindex');
      }
    } finally {
      await context.close();
    }
  });

  test('a seeker keeps the surfaces that are legitimately theirs', async ({ browser }) => {
    const context = await browser.newContext({ storageState: storageStateFor('seeker') });
    const page = await context.newPage();

    try {
      // `/dashboard/*` is not scholar-only: a seeker has their own enquiries and
      // their own account settings, including account deletion. Refusing them
      // here would be a regression, not a hardening — which is why this is
      // asserted rather than left implied.
      for (const [path, heading] of [
        ['/dashboard/requests', /my enquiries/i],
        ['/dashboard/settings', /settings/i],
      ] as const) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      }
    } finally {
      await context.close();
    }
  });

  test('each role reaches its own home', async ({ browser }) => {
    for (const [role, path, heading] of [
      ['scholar', '/dashboard', /./],
      ['admin', '/admin', /admin/i],
    ] as const) {
      const context = await browser.newContext({ storageState: storageStateFor(role) });
      const page = await context.newPage();

      try {
        await page.goto(path);
        await expect(page).not.toHaveURL(/\/login|\/403/);
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      } finally {
        await context.close();
      }
    }
  });
});

/**
 * The header has to agree with the session.
 *
 * `SiteHeader` is a client component and cannot read the session, so it
 * hardcoded "Log in" and showed it to everyone — a signed-in admin saw
 * signed-out chrome on every page while the pages themselves correctly gated
 * them in. Nothing caught it: every other test here asserts page content and
 * access control, and the nav chrome is neither.
 *
 * Scoped to `header` throughout, because the footer legitimately carries a
 * "Sign in" link and an unscoped text match would pass on that instead.
 */
test.describe('UF-5 · the header reflects the session', () => {
  test('signed out, it offers the way in', async ({ page }) => {
    await page.goto('/scholars');
    const header = page.locator('header');

    await expect(header.getByRole('link', { name: /^log in$/i })).toBeVisible();
    // "Create account", not "Become a scholar". M9 put a two-audience fork at
    // `/join` — half the people who click here want to hire, not teach — and the
    // scholar funnel kept its own landing page at `/become-a-scholar`, reached
    // from the footer and the marketing surface. The guarantee is unchanged: a
    // signed-out header must offer a way to register.
    await expect(header.getByRole('link', { name: /^create account$/i })).toBeVisible();
    await expect(header.getByRole('link', { name: /^create account$/i })).toHaveAttribute(
      'href',
      '/join',
    );

    // And must not offer to end a session that does not exist.
    await expect(header.getByRole('button', { name: /sign out/i })).toBeHidden();
  });

  for (const role of ['admin', 'scholar', 'seeker'] as const) {
    test(`signed in as ${role}, it offers the way out — not the way in`, async ({ browser }) => {
      const context = await browser.newContext({ storageState: storageStateFor(role) });
      const page = await context.newPage();

      try {
        await page.goto('/scholars');
        const header = page.locator('header');

        await expect(header.getByRole('button', { name: /sign out/i })).toBeVisible();

        // The regression this exists for. "Log in" must be *absent*, not merely
        // hidden: rendering both states and hiding one leaves it in the DOM,
        // reachable by assistive technology and by anything reading text rather
        // than layout.
        await expect(header.getByRole('link', { name: /^log in$/i })).toHaveCount(0);
        await expect(header.getByRole('link', { name: /become a scholar/i })).toHaveCount(0);

        // The account link must land somewhere this role may actually go — a
        // "Dashboard" that 403s is worse than no link at all. `roleHome()` is
        // shared with `resolveDestination` so the two cannot drift, and this
        // asserts the result from outside.
        const account = header.getByRole('link', {
          name: /^(dashboard|finish setting up|admin)$/i,
        });
        await expect(account).toBeVisible();
        await account.click();

        await expect(page).not.toHaveURL(/\/403|\/login/);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

        // Staff skip onboarding entirely (`accountLink`, as in
        // `resolveDestination`). This used to send the seeded admin — whose
        // `onboarded_at` is null, as staff's routinely is — to the "I want to
        // teach / I want to learn" chooser, a dead end with no way back to the
        // console. "Not a 403" was true the whole time, so assert the place.
        if (role === 'admin') {
          await expect(account).toHaveText(/admin/i);
          await expect(page).toHaveURL(/\/admin(\/|$)/);
        }
      } finally {
        await context.close();
      }
    });
  }

  /**
   * Signs in fresh rather than borrowing the seeker fixture.
   *
   * Every context built from `storageStateFor('seeker')` carries the *same* refresh
   * token, so signing out here revoked it for the rest of the run and every later
   * spec needing that role was silently signed out. It went unnoticed for as long
   * as no spec after this one used it; when `07-report-and-contact` did, two of its
   * tests passed in isolation and failed in the full suite.
   *
   * `signOut()` is `scope: 'local'` now, which is the right product behaviour —
   * tidying up one browser tab should not log you out of your phone — but it does
   * not help here, because "local" *is* that shared session. Owning the session is
   * what makes this test independent. Costs one OTP round trip.
   */
  test('signing out from the header actually ends the session', async ({ browser }) => {
    // `otp:email` is 3/15m/IP and the setup project has already spent all three.
    await clearRateLimits();

    const context = await browser.newContext();
    const page = await context.newPage();

    try {
      await signInThroughUi(page, SEEKER_EMAIL);

      await page.goto('/scholars');
      await page
        .locator('header')
        .getByRole('button', { name: /sign out/i })
        .click();

      // Back to the signed-out header, and genuinely signed out — a protected
      // route must now bounce to login rather than render.
      await expect(page.locator('header').getByRole('link', { name: /^log in$/i })).toBeVisible({
        timeout: 20_000,
      });

      await page.goto('/dashboard/requests');
      await expect(page).toHaveURL(/\/login/);
    } finally {
      await context.close();
    }
  });
});
