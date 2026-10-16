import { expect, test, type Page } from '@playwright/test';

/**
 * The programmatic-SEO tree: `/[country]/[state]/[city]` and its `[category]` leaf.
 *
 * PRD C16 calls this the product's entire SEO moat, which makes "does it render
 * something a crawler and a person can both use" a P0 question rather than a
 * cosmetic one. Two things this asserts that nothing else did:
 *
 *  - **The leaf exists and shows real rows.** Counted as *visible* nodes, never by
 *    grepping HTML: stranded content sits in a `div[hidden]` and greps clean
 *    (AGENTS.md § Verifying UI in a browser).
 *  - **A bad URL in this tree does not 500.** It did, on every one of these routes,
 *    until `notFound()` was replaced with a rendered state — see
 *    `src/shared/feedback/not-found-state.tsx`. That is the regression this file
 *    exists to catch, because the URL space here is enormous and every typo lands
 *    in it.
 */

/** Seeded, and asserted as a fixture rather than assumed. */
const CITY = {
  country: 'india',
  state: 'telangana',
  city: 'hyderabad',
  name: 'Hyderabad',
} as const;
const TITLE_CATEGORY = { slug: 'hafiz', label: 'Hafiz' } as const;
const SERVICE_CATEGORY = {
  path: '/india/uttar-pradesh/lucknow/tarawih',
  label: 'Tarawih',
  city: 'Lucknow',
} as const;
/** A real city and a real service with nobody offering it there. */
const EMPTY_CATEGORY = { path: '/india/bihar/patna/nikah', label: 'Nikah', city: 'Patna' } as const;

const cityPath = `/${CITY.country}/${CITY.state}/${CITY.city}`;
const leafPath = `${cityPath}/${TITLE_CATEGORY.slug}`;

type Findings = { errors: string[]; failed: string[] };

function watch(page: Page): Findings {
  const findings: Findings = { errors: [], failed: [] };
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') findings.errors.push(m.text());
  });
  page.on('pageerror', (e) => findings.errors.push(`[pageerror] ${e.message}`));
  page.on('response', (r) => {
    if (r.status() >= 400) findings.failed.push(`${r.status()} ${r.url()}`);
  });
  return findings;
}

/** Visible profile links inside the results grid, by `offsetParent`. */
async function visibleScholarLinks(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('main ul li a[href^="/scholars/"]')]
      .filter((n) => (n as HTMLElement).offsetParent !== null && n.getClientRects().length > 0)
      .map((n) => n.getAttribute('href') ?? ''),
  );
}

async function metaRobots(page: Page): Promise<string | null> {
  return page.evaluate(
    () => document.querySelector('meta[name="robots"]')?.getAttribute('content') ?? null,
  );
}

async function jsonLdTypes(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('script[type="application/ld+json"]')]
      .flatMap((s) => {
        try {
          const parsed = JSON.parse(s.textContent ?? 'null');
          return Array.isArray(parsed) ? parsed : [parsed];
        } catch {
          return [];
        }
      })
      .map((node) => (node as { '@type'?: string })?.['@type'] ?? '')
      .filter(Boolean),
  );
}

test.describe('city × category leaf pages', () => {
  test('a title category lists the scholars who hold it, and they are clickable', async ({
    page,
  }) => {
    const findings = watch(page);
    const response = await page.goto(leafPath);
    expect(response?.status(), `${leafPath} did not answer 200`).toBe(200);

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      `${TITLE_CATEGORY.label} in ${CITY.name}`,
    );

    const links = await visibleScholarLinks(page);
    expect(
      links.length,
      `no visible scholar cards on ${leafPath} — the seed has a ${TITLE_CATEGORY.slug} in ` +
        `${CITY.name}, so an empty grid here is either a broken query or a stranded boundary. ` +
        'Run `pnpm db:reset` if the fixture has drifted.',
    ).toBeGreaterThanOrEqual(1);

    /* Indexable, canonical to itself, and marked up.

       `toBe`, not "does not contain noindex": a page that emits *no* robots meta
       is also indexable in effect, so the weaker assertion passed while the leaf
       was silently dropping the root layout's `index, follow` — a page metadata
       field set to `undefined` clears the inherited value rather than inheriting
       it. This is the version that noticed. */
    expect(await metaRobots(page)).toBe('index, follow');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      new RegExp(`${leafPath}$`),
    );
    expect(await jsonLdTypes(page)).toContain('BreadcrumbList');

    // Presence is not navigation: drive the first card rather than trusting the href.
    await page.locator(`main ul li a[href="${links[0]}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`${links[0]}$`));

    expect(findings.errors, 'the leaf page logged console errors').toEqual([]);
    expect(findings.failed, 'the leaf page had failed requests').toEqual([]);
  });

  test('a service category renders and is marked up as a Service', async ({ page }) => {
    const response = await page.goto(SERVICE_CATEGORY.path);
    expect(response?.status()).toBe(200);

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      `${SERVICE_CATEGORY.label} in ${SERVICE_CATEGORY.city}`,
    );
    expect((await visibleScholarLinks(page)).length).toBeGreaterThanOrEqual(1);

    const types = await jsonLdTypes(page);
    expect(types).toContain('BreadcrumbList');
    // A *title* is a credential and must never be marked up as a Service; a
    // service must be. Both halves matter, so both are asserted.
    expect(types).toContain('Service');

    await page.goto(leafPath);
    expect(await jsonLdTypes(page)).not.toContain('Service');
  });

  test('an empty category is honest, offers a way on, and is not indexed', async ({ page }) => {
    const response = await page.goto(EMPTY_CATEGORY.path);
    expect(response?.status()).toBe(200);

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      `${EMPTY_CATEGORY.label} in ${EMPTY_CATEGORY.city}`,
    );
    expect(await visibleScholarLinks(page)).toEqual([]);

    // An empty leaf is thin content; it stays out of the index until it has rows.
    expect(await metaRobots(page), `${EMPTY_CATEGORY.path} must be noindex while empty`).toMatch(
      /noindex/,
    );

    // A dead end with no next action is the empty state B8 exists to prevent.
    await expect(
      page.getByRole('link', { name: /work online|anywhere|everyone in/i }).first(),
    ).toBeVisible();
  });

  test('the city page links into the tree, and the link works', async ({ page }) => {
    await page.goto(cityPath);

    const chip = page.locator(`main a[href="${leafPath}"]`).first();
    await expect(
      chip,
      'the city page must link to its category leaves — a page in the sitemap with no internal ' +
        'link into it is a page nobody finds',
    ).toBeVisible();

    await chip.click();
    await expect(page).toHaveURL(new RegExp(`${leafPath}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      `${TITLE_CATEGORY.label} in ${CITY.name}`,
    );
  });

  test('the sitemap advertises the leaves, and only the ones with rows', async ({ request }) => {
    const res = await request.get('/sitemap.xml');
    expect(res.status()).toBe(200);
    const xml = await res.text();

    expect(xml, 'the city hub is missing from the sitemap').toContain(`${cityPath}</loc>`);
    expect(xml, 'the category leaf is missing from the sitemap').toContain(`${leafPath}</loc>`);
    expect(
      xml,
      `${EMPTY_CATEGORY.path} has no scholars and must not be submitted — thin pages train a ` +
        'crawler to expect thin content from this section',
    ).not.toContain(`${EMPTY_CATEGORY.path}</loc>`);
  });
});

/**
 * The regression guard for the 500s.
 *
 * Every one of these answered `500 Internal Server Error` with a 21-byte body —
 * no HTML, no theme, no way back — because `notFound()` on an SSG route under a
 * streaming layout throws `Invalid revalidate configuration provided: 0 < 1`
 * inside Next's cache-store path.
 */
test.describe('a bad URL in the SEO tree degrades, never 500s', () => {
  const CASES = [
    { path: '/scholars/no-such-scholar-exists', what: 'an unknown scholar slug' },
    { path: '/scholars/no-such-scholar-exists/resume', what: 'an unknown résumé' },
    { path: '/india/maharashtra/hyderabad', what: 'a real city under the wrong state' },
    { path: '/india/telangana/no-such-city', what: 'an unknown city' },
    { path: `${cityPath}/no-such-category`, what: 'an unknown category' },
    { path: '/india/maharashtra/hyderabad/hafiz', what: 'a leaf under the wrong state' },
  ] as const;

  for (const { path, what } of CASES) {
    test(`${what} (${path})`, async ({ page }) => {
      const findings = watch(page);
      const response = await page.goto(path);

      expect(
        response?.status(),
        `${path} answered ${response?.status()} — anything 5xx here is the notFound() defect back`,
      ).toBeLessThan(500);

      // A real page, in the design system, with a way out.
      const heading = page.getByRole('heading', { level: 1 });
      await expect(heading).toBeVisible();
      await expect(
        page.getByRole('link', { name: /browse scholars|go home/i }).first(),
      ).toBeVisible();

      // Stylesheet actually loaded — otherwise this is a claim about browser defaults.
      const token = await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--muted-foreground').trim(),
      );
      expect(token, `${path}: stylesheet did not load`).not.toBe('');

      // The response is a 200 by construction (the shell streams before the page
      // knows), so `noindex` is the only thing keeping these URLs out of the index.
      expect(await metaRobots(page), `${path} must be noindex`).toMatch(/noindex/);

      // Exactly one main landmark: `notFound()` used to nest the root not-found
      // page, with its own header, footer and <main>, inside the layout's.
      expect(await page.locator('main').count(), `${path} has more than one <main>`).toBe(1);

      expect(findings.errors.filter((e) => !/turnstile/i.test(e))).toEqual([]);
      expect(findings.failed).toEqual([]);
    });
  }
});
