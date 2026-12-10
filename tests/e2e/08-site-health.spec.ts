import { expect, test, type Browser, type Page } from '@playwright/test';

import { LISTED_SCHOLAR, storageStateFor } from './support/roles';

/**
 * Whole-site health: does every route actually render, for the audience it is for,
 * without shouting in the console?
 *
 * This exists because every defect found in the production-readiness pass was
 * invisible to `pnpm verify` and `pnpm build`. "It compiles" and "it renders" are
 * different claims, and only one of them is what a visitor experiences.
 *
 * Three rules it follows, each of which has already cost this project a debugging
 * pass (see AGENTS.md § Verifying UI in a browser):
 *
 *  - **Visibility is asserted with `offsetParent`, never with text.** `innerText` on
 *    a `display:none` element falls back to `textContent`, so text-based checks pass
 *    for content nobody can see. That is exactly how two home-page sections went
 *    missing for four milestones.
 *  - **A string in the HTML proves nothing.** Stranded content sits in a
 *    `div[hidden]` and greps clean, so this counts *visible* nodes.
 *  - **Presence is not interactivity.** Where a route's whole point is a control,
 *    the control is driven rather than merely found.
 */

/** Console messages that are noise rather than a defect. */
const IGNORABLE = [
  // Cloudflare's test-mode widget announces itself; not our code.
  /turnstile/i,
  // React's own dev-only hydration hints do not appear in a production build, but
  // the Turnstile iframe is third-party and may log its own.
  /challenges\.cloudflare\.com/i,
];

type Findings = { errors: string[]; failed: string[] };

function watch(page: Page): Findings {
  const findings: Findings = { errors: [], failed: [] };

  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    const text = m.text();
    if (IGNORABLE.some((re) => re.test(text))) return;
    findings.errors.push(`[${m.type()}] ${text}`);
  });

  page.on('pageerror', (e) => findings.errors.push(`[pageerror] ${e.message}`));

  page.on('response', (r) => {
    const url = r.url();
    if (r.status() < 400) return;
    if (IGNORABLE.some((re) => re.test(url))) return;
    findings.failed.push(`${r.status()} ${url}`);
  });

  return findings;
}

/**
 * How much of the page a human can actually see.
 *
 * `offsetParent` is null for anything `display:none`, and `getClientRects()` catches
 * a node laid out but collapsed to nothing. The measure that matters is **visible
 * text length**, not a node count: a skeleton is made of `<div>`s carrying no text,
 * so counting elements would score an unresolved Suspense fallback as a rendered
 * page — which is the very confusion this file exists to prevent.
 */
async function visibleContent(page: Page) {
  return page.evaluate(() => {
    const main = document.querySelector('main');
    const root = main ?? document.body;

    const isVisible = (n: Element) =>
      (n as HTMLElement).offsetParent !== null && n.getClientRects().length > 0;

    const textNodes = [...root.querySelectorAll('h1,h2,h3,h4,p,li,dt,dd,summary,button,a,label')]
      .filter(isVisible)
      .filter((n) => (n.textContent ?? '').trim().length > 0);

    return {
      hasMain: main !== null,
      nodes: textNodes.length,
      // Deliberately `innerText`, and only on an element already proven visible —
      // the fallback-to-textContent trap only bites when visibility is *inferred*
      // from the text rather than established first.
      textLength: (root as HTMLElement).innerText.replace(/\s+/g, ' ').trim().length,
      h1: [...document.querySelectorAll('h1')]
        .filter(isVisible)
        .map((n) => n.textContent?.trim() ?? ''),
    };
  });
}

async function check(page: Page, path: string, opts: { minText?: number } = {}) {
  const findings = watch(page);
  const response = await page.goto(path);

  expect(response, `${path} produced no response`).not.toBeNull();
  expect(response!.status(), `${path} returned ${response!.status()}`).toBeLessThan(400);

  // Playwright reports `visible` and fires rAF, so React's batched Suspense reveal
  // really happens — unlike in a background tab, where content legitimately stays
  // in the hidden staging container with the fallback still on screen.
  expect(await page.evaluate(() => document.visibilityState)).toBe('visible');

  /*
    Wait for the *heading*, not for `load`.

    Every dashboard and admin route streams its body inside `<Suspense>` whose
    fallback is a grid of skeleton `<div>`s. `load` fires while that fallback is
    still on screen, so asserting then measures the skeleton and reports a working
    page as empty. The h1 arrives with the real content, which makes it the honest
    signal that the boundary resolved — and a genuine failure to resolve fails here
    with "no visible h1" rather than passing quietly.
  */
  await expect(page.locator('h1').first()).toBeVisible({ timeout: 20_000 });

  const content = await visibleContent(page);

  expect(content.hasMain, `${path} has no <main> landmark`).toBe(true);
  expect(content.h1.length, `${path} has no visible <h1>`).toBeGreaterThanOrEqual(1);
  expect(
    content.textLength,
    `${path} shows only ${content.textLength} characters of visible text ` +
      `(${content.nodes} nodes) — a blank page returns 200 too`,
  ).toBeGreaterThanOrEqual(opts.minText ?? 200);

  expect(findings.errors, `${path} logged console errors`).toEqual([]);
  expect(findings.failed, `${path} had failed requests`).toEqual([]);

  return content;
}

/** Every route a visitor can reach without an account. */
const PUBLIC_ROUTES = [
  '/',
  '/scholars',
  '/scholars?verified=1&mode=online',
  `/scholars/${LISTED_SCHOLAR.slug}`,
  `/scholars/${LISTED_SCHOLAR.slug}/resume`,
  '/india/telangana/hyderabad',
  // The C16 leaf. Swept here as well as driven in `11-seo-tree`, because this file
  // is the one that would notice a console error or a failed request on it.
  '/india/telangana/hyderabad/hafiz',
  '/india/uttar-pradesh/lucknow/tarawih',
  '/about',
  '/contact',
  '/faq',
  '/pricing',
  '/privacy',
  '/terms',
  '/safeguarding',
  '/become-a-scholar',
  '/join',
  '/login',
] as const;

test.describe('every public route renders and stays quiet', () => {
  for (const path of PUBLIC_ROUTES) {
    test(`${path}`, async ({ page }) => {
      await check(page, path);
    });
  }

  test('/403 answers 403 and renders the refusal, not a crash', async ({ page }) => {
    // Its own test rather than a PUBLIC_ROUTES entry since ADR-010: `/403` calls
    // `forbidden()` and is prerendered *as a 403*, which is what lets the proxy's
    // rewrite answer 403 — so the sweep's `< 400` would now be the wrong assertion.
    const findings = watch(page);
    const res = await page.goto('/403');
    expect(res?.status()).toBe(403);

    await expect(page.getByRole('heading', { level: 1, name: /don.t have access/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /go home/i }).first()).toBeVisible();

    // Deliberately terse — a refusal with a way out and nothing else. Measured at
    // 187 characters; the floor sits just under it, so a *blank* 403 still fails.
    const content = await visibleContent(page);
    expect(content.hasMain, '/403 has no <main> landmark').toBe(true);
    expect(content.textLength).toBeGreaterThanOrEqual(150);

    // As for the 404 below: the browser logs every non-2xx document load as a
    // console error, so a *correct* 403 reports one by construction.
    const unexpected = findings.errors.filter((e) => !/Failed to load resource.*403/.test(e));
    expect(unexpected, '/403 logged errors beyond its own status').toEqual([]);
    // The document's own 403 is the point of the test, not a failed request; any
    // other non-2xx response (a chunk, a prefetch) is still a finding.
    const failed = findings.failed.filter((f) => !/^403 \S+\/403$/.test(f));
    expect(failed, '/403 had failed requests beyond its own status').toEqual([]);
  });

  test('a route that does not exist renders the 404 page, not a crash', async ({ page }) => {
    const findings = watch(page);
    const res = await page.goto('/this-route-does-not-exist');
    expect(res?.status()).toBe(404);

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(
      page.getByRole('link', { name: /browse scholars|go home/i }).first(),
    ).toBeVisible();

    /*
      The navigation's own 404 is not a defect — the browser logs every non-2xx
      document load as a console error, so a *correct* 404 page reports one by
      construction. Anything else here is real.
    */
    const unexpected = findings.errors.filter(
      (e) => !/Failed to load resource.*404/.test(e) && !/this-route-does-not-exist/.test(e),
    );
    expect(unexpected, 'the 404 page logged errors beyond its own status').toEqual([]);
  });
});

/**
 * The same routes in Layl.
 *
 * `localStorage.theme` then reload, never a toggle-then-assert: the theme is applied
 * before hydration by next-themes, and a class flipped afterwards leaves computed
 * styles a frame behind.
 */
// Skipped: the site is light-only since ADR-012 (ThemeProvider forces light), so there is no Layl to render.
test.describe.skip('Layl (dark) renders the same routes', () => {
  for (const path of ['/', '/scholars', `/scholars/${LISTED_SCHOLAR.slug}`, '/contact'] as const) {
    test(`${path} in Layl`, async ({ page }) => {
      await page.goto('/');
      await page.evaluate(() => localStorage.setItem('theme', 'dark'));

      const findings = watch(page);
      await page.goto(path);
      await page.waitForLoadState('load');

      // The stylesheet must have loaded, or every following claim is about browser
      // defaults rather than about Noor.
      const tokens = await page.evaluate(() => {
        const s = getComputedStyle(document.documentElement);
        return {
          muted: s.getPropertyValue('--muted-foreground').trim(),
          focus: s.getPropertyValue('--focus-ring').trim(),
          dark: document.documentElement.classList.contains('dark'),
        };
      });

      expect(tokens.muted, `${path}: stylesheet did not load in Layl`).not.toBe('');
      expect(tokens.focus, `${path}: --focus-ring is unset in Layl`).not.toBe('');
      expect(tokens.dark, `${path}: .dark was not applied`).toBe(true);

      await expect(page.locator('h1').first()).toBeVisible({ timeout: 20_000 });
      const content = await visibleContent(page);
      expect(content.textLength).toBeGreaterThanOrEqual(200);
      expect(findings.errors, `${path} logged console errors in Layl`).toEqual([]);
    });
  }
});

/** Signed-in surfaces, per role — none of which had ever been swept. */
const ROLE_ROUTES = {
  seeker: [
    '/dashboard',
    '/dashboard/requests',
    '/dashboard/my-requests',
    '/dashboard/my-requests/new',
    '/dashboard/saved',
    '/dashboard/saved-searches',
    '/dashboard/messages',
    '/dashboard/notifications',
    '/dashboard/settings',
  ],
  scholar: [
    '/dashboard',
    '/dashboard/profile',
    '/dashboard/profile/edit',
    '/dashboard/opportunities',
    '/dashboard/applications',
    '/dashboard/requests',
    '/dashboard/messages',
    '/dashboard/notifications',
    '/dashboard/settings',
    '/onboarding/scholar/identity',
    '/onboarding/scholar/services',
    '/onboarding/scholar/documents',
    '/onboarding/scholar/review',
  ],
  admin: [
    '/admin',
    '/admin/verification',
    '/admin/reports',
    '/admin/messages',
    '/admin/users',
    '/admin/requests',
    '/admin/reviews',
  ],
} as const;

for (const [role, routes] of Object.entries(ROLE_ROUTES) as [
  keyof typeof ROLE_ROUTES,
  readonly string[],
][]) {
  test.describe(`${role} surfaces render`, () => {
    test(`all ${role} routes`, async ({ browser }: { browser: Browser }) => {
      const context = await browser.newContext({ storageState: storageStateFor(role) });
      const page = await context.newPage();

      try {
        for (const path of routes) {
          /*
            A low content floor here, on purpose.

            Several of these legitimately render an *empty state* against the seed —
            a seeker with no saved profiles, an admin with an empty verification
            queue — and an empty state is short by design. So the assertions that
            carry the weight on these routes are the ones below and in `check`: a
            visible `<h1>` (which is what proves the streamed boundary resolved
            rather than leaving a skeleton on screen), no console errors, no failed
            requests, and no silent bounce to `/login` or `/403`. The floor is only
            here to catch a genuinely blank page, which returns 200 too.

            Thinness of individual empty states is tracked separately as a UX item;
            it is not something this spec should decide.
          */
          // 40 characters: the tersest legitimate state measured is
          // `/admin/reports` with an empty queue at 52 ("Moderation · 0 open ·
          // Nothing to review · No open reports."). A page that rendered nothing
          // but its heading scores well under this.
          await check(page, path, { minText: 40 });
          // Never silently bounced: a route in this list is one this role may open.
          expect(
            new URL(page.url()).pathname,
            `${role} was redirected away from ${path}`,
          ).not.toMatch(/^\/(login|403)$/);
        }
      } finally {
        await context.close();
      }
    });
  });
}

test.describe('the layout holds at phone width', () => {
  test('no horizontal overflow on the routes a phone user starts from', async ({ browser }) => {
    // Moto G Power, the device the PRD's performance budget names.
    const context = await browser.newContext({ viewport: { width: 412, height: 823 } });
    const page = await context.newPage();

    try {
      for (const path of [
        '/',
        '/scholars',
        `/scholars/${LISTED_SCHOLAR.slug}`,
        '/contact',
        '/login',
      ]) {
        await page.goto(path);
        await page.waitForLoadState('load');

        const overflow = await page.evaluate(() => {
          const doc = document.documentElement;
          // A few pixels of rounding are normal; a sideways-scrolling page is not.
          const slack = 2;
          const offenders = [...document.querySelectorAll('body *')]
            .filter((n) => {
              const r = n.getBoundingClientRect();
              return r.width > 0 && r.right > doc.clientWidth + slack;
            })
            .slice(0, 5)
            .map(
              (n) => `${n.tagName.toLowerCase()}.${(n.className || '').toString().slice(0, 60)}`,
            );
          return { scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth, offenders };
        });

        expect(
          overflow.scrollWidth,
          `${path} scrolls sideways at 412px. First offenders: ${overflow.offenders.join(' | ')}`,
        ).toBeLessThanOrEqual(overflow.clientWidth + 2);
      }
    } finally {
      await context.close();
    }
  });
});
