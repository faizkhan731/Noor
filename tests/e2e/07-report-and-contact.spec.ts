import { expect, test, type Browser, type Page } from '@playwright/test';

import { clearRateLimits, deleteE2eModerationRows } from './support/db';
import { LISTED_SCHOLAR, runMarker, storageStateFor } from './support/roles';

/**
 * TS-5 and C11 — the two inbound channels that had no front end at all.
 *
 * Both had complete, correct server halves and **zero call sites**:
 * `reportSubject` and `reportReview` were never invoked from anywhere in the
 * product, and `/contact` rendered a card of inputs with no `<form>` element and a
 * permanently `disabled` submit. So `reports` could never receive a row, and the
 * admin-only safeguarding partition guarded an empty table — while the moderation
 * runbook and `/contact`'s own copy both promised otherwise.
 *
 * Nothing else in the suite could have noticed. `pnpm verify` and `pnpm build` were
 * green the whole time, because "this action has no caller" is not a type error.
 *
 * Each test drives its own contexts rather than using `test.use` at describe level,
 * which is the idiom the rest of this suite settled on (`05-auth-and-access`) and
 * which keeps a multi-role journey inside one test instead of leaking a
 * precondition from the test above it.
 */

async function as(browser: Browser, role: 'seeker' | 'admin', fn: (page: Page) => Promise<void>) {
  const context = await browser.newContext({ storageState: storageStateFor(role) });
  const page = await context.newPage();
  try {
    await fn(page);
  } finally {
    await context.close();
  }
}

/**
 * Leave the database as we found it.
 *
 * Not merely tidiness. `supabase/tests/account_erasure.test.sql` asserts that
 * exactly **one** report exists against the seeded scholar's id — it is proving
 * that erasure does not destroy safeguarding material — and this spec reports that
 * same scholar. Two runs and the pgTAP suite failed with `have: 3, want: 1`, which
 * reads as a broken erasure guarantee and is really a dirty fixture. The E2E layer
 * writes into the seeded database, so it owns putting it back.
 *
 * `global-setup.ts` clears these too, which covers whatever an interrupted run left
 * behind; this is what stops a *completed* run polluting the next thing that looks
 * at the data.
 */
test.afterAll(async () => {
  await deleteE2eModerationRows();
});

test.describe('TS-5 · the report affordance reaches moderation', () => {
  test('a signed-out visitor is sent to sign in, and keeps what they wrote', async ({ page }) => {
    await page.goto(`/scholars/${LISTED_SCHOLAR.slug}`);

    const report = page.getByRole('button', { name: /^report this profile$/i }).first();
    await expect(report).toBeVisible();
    await report.click();

    // The form opens for everyone. Deferring the auth check to the action is what
    // lets this profile stay a fully cached static shell — a session read at render
    // time would punch a dynamic hole through it.
    await page
      .getByLabel(/anything that would help us act/i)
      .first()
      .fill('Written before signing in.');
    await page.getByRole('button', { name: /send report/i }).click();

    await expect(page).toHaveURL(/\/login\?next=/);
    expect(decodeURIComponent(page.url())).toContain(`/scholars/${LISTED_SCHOLAR.slug}`);

    // The draft survives the detour, like the enquiry composer's (docs/03 UF-1).
    const stashed = await page.evaluate(() => sessionStorage.getItem('noor:report-draft'));
    expect(stashed, 'the report draft was not stashed before the redirect').toContain(
      'Written before signing in.',
    );
  });

  test('a report raised in the product arrives in the staff queue', async ({ browser }) => {
    // `report` is 10/day/user, and this suite may run many times a day.
    await clearRateLimits();

    const marker = runMarker('report');

    await as(browser, 'seeker', async (page) => {
      await page.goto(`/scholars/${LISTED_SCHOLAR.slug}`);
      await page
        .getByRole('button', { name: /^report this profile$/i })
        .first()
        .click();

      // Not the safeguarding option: that one is partitioned to `admin` only, and
      // the queue is read below as a general moderation queue.
      await page
        .getByLabel(/what is wrong/i)
        .first()
        .selectOption('inaccurate');
      await page
        .getByLabel(/anything that would help us act/i)
        .first()
        .fill(`${marker} — automated check of the TS-5 affordance.`);

      await page.getByRole('button', { name: /send report/i }).click();

      // An acknowledgement that stays on screen, not only a toast that scrolls
      // away — someone who cannot tell whether it worked reports it three times.
      await expect(page.getByText(/thank you/i).first()).toBeVisible();
    });

    await as(browser, 'admin', async (page) => {
      await page.goto('/admin/reports');
      await expect(page.getByRole('heading', { level: 1, name: /moderation/i })).toBeVisible();
      await expect(page.getByText(marker, { exact: false }).first()).toBeVisible();
    });
  });

  test('the safeguarding option says where it goes, before it is sent', async ({ browser }) => {
    await as(browser, 'seeker', async (page) => {
      await page.goto(`/scholars/${LISTED_SCHOLAR.slug}`);
      await page
        .getByRole('button', { name: /^report this profile$/i })
        .first()
        .click();

      // `safeguarding` is the default, and the consequences are stated up front:
      // a restricted queue, and exemption from erasure on request.
      await expect(page.getByText(/only Noor administrators can read/i)).toBeVisible();
      await expect(page.getByText(/even if you later close your account/i)).toBeVisible();
    });
  });
});

test.describe('C11 · the contact form actually sends', () => {
  test('a visitor can send a message and is told where it went', async ({ page }) => {
    await clearRateLimits();

    const marker = runMarker('contact');
    await page.goto('/contact');

    const send = page.getByRole('button', { name: /send message/i });
    await expect(send).toBeVisible();

    await page.getByLabel(/your name/i).fill('E2E Reporter');
    await page.getByLabel(/^email$/i).fill('e2e-contact@example.test');
    await page.getByLabel(/what is this about/i).selectOption('support');
    await page
      .getByLabel(/^message$/i)
      .fill(`${marker} — automated check that the contact form posts somewhere.`);

    /*
      Turnstile really renders here — `playwright.config.ts` builds with
      Cloudflare's published always-pass pair, which is not a bypass: the widget
      renders, issues a real token, and the server really verifies it. So waiting
      for the button to become enabled is also the assertion that the widget is
      wired to this form, and that the bot check is not silently absent.
    */
    await expect(send).toBeEnabled({ timeout: 30_000 });
    await send.click();

    await expect(page.getByText(/your message has reached us/i)).toBeVisible();
  });

  test('an empty message is refused locally, from the same schema the server uses', async ({
    page,
  }) => {
    await page.goto('/contact');

    const send = page.getByRole('button', { name: /send message/i });
    await expect(send).toBeEnabled({ timeout: 30_000 });
    await send.click();

    await expect(page.getByText(/please tell us your name/i)).toBeVisible();
    await expect(page.getByText(/at least a sentence/i)).toBeVisible();
    await expect(page.getByText(/your message has reached us/i)).toBeHidden();
  });

  test('the honeypot is hidden from assistive technology and from the tab order', async ({
    page,
  }) => {
    await page.goto('/contact');

    await expect(page.locator('#contact-company')).toHaveAttribute('tabindex', '-1');
    await expect(page.locator('[aria-hidden="true"] #contact-company')).toHaveCount(1);
  });

  test('a safeguarding topic says where it goes before it is sent', async ({ page }) => {
    await page.goto('/contact');
    await page.getByLabel(/what is this about/i).selectOption('safeguarding');

    await expect(page.getByText(/only Noor administrators can read/i)).toBeVisible();
    await expect(page.getByText(/contact your local authorities first/i)).toBeVisible();
  });
});

test.describe('the contact inbox is staff-only and reachable', () => {
  test('an admin reaches it from the console, not only by URL', async ({ browser }) => {
    await as(browser, 'admin', async (page) => {
      await page.goto('/admin');

      // The admin console has shipped orphan pages twice. A link, not a guess.
      const link = page.getByRole('link', { name: /contact inbox/i }).first();
      await expect(link).toBeVisible();
      await link.click();

      await expect(page.getByRole('heading', { level: 1, name: /contact inbox/i })).toBeVisible();
      await expect(page.locator('main')).not.toBeEmpty();
    });
  });

  test('a seeker is refused it, as a page with a way out', async ({ browser }) => {
    await as(browser, 'seeker', async (page) => {
      await page.goto('/admin/messages');

      await expect(
        page.getByRole('heading', { level: 1, name: /don.t have access/i }),
        '/admin/messages did not refuse a seeker with the 403 page',
      ).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: /contact inbox/i })).toBeHidden();
    });
  });
});
