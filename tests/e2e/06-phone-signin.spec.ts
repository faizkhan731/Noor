import { expect, test } from '@playwright/test';

import { clearRateLimits } from './support/db';

/**
 * Signing in with a phone number.
 *
 * A second entry point rather than a fallback: a large share of this audience
 * reaches the internet through a number rather than an email address they check.
 *
 * Driven against `[auth.sms.test_otp]` in `supabase/config.toml`, which maps a few
 * seeded numbers to a fixed code. That is not a bypass of the auth path — GoTrue
 * still issues, stores and verifies a real OTP, and an unlisted number still goes
 * to the (locally unconfigured) provider and fails. It only removes the handset.
 *
 * The number below is reserved for this spec. It deliberately does *not* match any
 * seeded profile's phone: GoTrue identifies users by the phone identity, so
 * signing in with a number that belongs to an existing email account creates a
 * second account rather than linking to it. That is a real gap — see the note at
 * the foot of this file — and a test that quietly relied on it would hide it.
 */
const TEST_PHONE = '919820099887';
const TEST_CODE = '123456';

test.describe('phone sign-in', () => {
  // Each test below requests a code, and the SMS bucket allows three per half
  // hour per IP — deliberately tight, because an SMS costs real money. Clearing
  // between tests keeps the limit meaningful in production while letting the
  // suite run more than once in an afternoon.
  test.beforeEach(async () => {
    await clearRateLimits();
  });

  test('the channel toggle swaps the field and names the right action', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('button', { name: /email me a code/i })).toBeEnabled({
      timeout: 30_000,
    });

    // Email is the default, and its field is the one on screen.
    await expect(page.getByLabel('Email address')).toBeVisible();
    await expect(page.getByLabel(/phone number/i)).toBeHidden();

    // The radio is `sr-only` with the label as the hit target, which is what a
    // real user clicks — so the test clicks it too rather than reaching past the
    // label to force the input.
    await page.locator('label[for="channel-phone"]').click();

    await expect(page.getByLabel(/phone number/i)).toBeVisible();
    await expect(page.getByLabel('Email address')).toBeHidden();

    // The button must name the channel it will actually use. "Email me a code"
    // beside a phone field is a small lie that costs trust in the whole form.
    await expect(page.getByRole('button', { name: /text me a code/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /email me a code/i })).toHaveCount(0);
  });

  test('a number typed as people write it is accepted and signs them in', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('button', { name: /email me a code/i })).toBeEnabled({
      timeout: 30_000,
    });

    await page.locator('label[for="channel-phone"]').click();

    // Spaces and a leading `+` on purpose: that is how a number is read aloud and
    // pasted, and rejecting it for punctuation teaches the user nothing.
    await page.getByLabel(/phone number/i).fill('+91 98200 99887');
    await page.getByRole('button', { name: /text me a code/i }).click();

    await expect(page.getByRole('heading', { name: /enter your code/i })).toBeVisible({
      timeout: 20_000,
    });

    // Echoed back normalised, with the `+` restored — the stored form is bare
    // digits, which nobody recognises as their own number.
    await expect(page.getByText(`+${TEST_PHONE}`)).toBeVisible();

    await page.getByLabel('Digit 1 of 6').click();
    await page.keyboard.type(TEST_CODE, { delay: 30 });

    // Signed in: off the login route, and not bounced back to it.
    await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
  });

  test('a wrong code is refused without revealing which part was wrong', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('button', { name: /email me a code/i })).toBeEnabled({
      timeout: 30_000,
    });

    await page.locator('label[for="channel-phone"]').click();
    await page.getByLabel(/phone number/i).fill(TEST_PHONE);
    await page.getByRole('button', { name: /text me a code/i }).click();
    await expect(page.getByRole('heading', { name: /enter your code/i })).toBeVisible({
      timeout: 20_000,
    });

    await page.getByLabel('Digit 1 of 6').click();
    await page.keyboard.type('000000', { delay: 30 });

    // Still on the code screen, with an error, and still not signed in. The
    // message must not distinguish expired from wrong from never-issued — each
    // of those tells someone guessing something they should not learn.
    await expect(page.getByRole('alert').filter({ hasText: /\S/ }).first()).toBeVisible({
      timeout: 20_000,
    });
    await expect(page).toHaveURL(/\/login/);
  });

  test('a malformed number is rejected before any code is sent', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('button', { name: /email me a code/i })).toBeEnabled({
      timeout: 30_000,
    });

    await page.locator('label[for="channel-phone"]').click();
    // A leading zero is the most common paste error — a national trunk prefix
    // where E.164 wants a country code.
    await page.getByLabel(/phone number/i).fill('0912345678');
    await page.getByRole('button', { name: /text me a code/i }).click();

    // Never reaches the code stage, and says so.
    await expect(page.getByRole('heading', { name: /enter your code/i })).toBeHidden();
    await expect(page.getByRole('alert').filter({ hasText: /\S/ }).first()).toBeVisible({
      timeout: 15_000,
    });
  });
});

/*
 * KNOWN GAP — phone and email identities are not linked.
 *
 * GoTrue keys users on the identity used to sign in, so the same person arriving
 * once by email and once by phone ends up with two `auth.users` rows, two
 * profiles and two sets of enquiries. Linking them needs a deliberate design
 * decision — which identity is canonical, what proves they are the same person,
 * what happens to data already attached to each — and is not something to bolt on
 * to a login form. Recorded here because the seeded phones in `config.toml`
 * belong to existing email accounts, and anyone reading this spec should know
 * that signing in with one produces a new account rather than the old one.
 */
