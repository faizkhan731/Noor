import { expect, type Page } from '@playwright/test';

import { clearMailbox, readOtp } from './mail';

/**
 * Sign in through the real UI: request a code, read it out of Mailpit, type it.
 *
 * Extracted from `auth.setup.ts` so a spec can obtain a **session of its own**
 * rather than borrowing one from a storage-state fixture.
 *
 * That distinction turned out to matter. Every context built from
 * `storageStateFor('seeker')` carries the *same* refresh token, so a spec that
 * signs out — `05-auth-and-access.spec.ts` does, deliberately, to prove that
 * signing out ends the session — revokes the token for the whole run. Every later
 * spec needing that role was then silently signed out, and the symptom was two
 * tests that passed in isolation and failed in the full suite: the least
 * debuggable shape a failure has. Changing the scope of `signOut()` to `'local'`
 * (which is the right product behaviour, see `features/auth/actions.ts`) is not
 * sufficient on its own, because "local" is that same shared session.
 *
 * Costs one OTP round trip. Use it only where a spec must destroy the session it
 * is holding; everything else should keep using the fixtures.
 */
export async function signInThroughUi(page: Page, email: string): Promise<void> {
  await clearMailbox();

  await page.goto('/login');

  const submit = page.getByRole('button', { name: /email me a code/i });

  // Covers two races at once — filling before hydration, and clicking before
  // Turnstile has issued a token. The button is disabled until the challenge
  // resolves, which is also true for a human.
  await expect(submit).toBeEnabled({ timeout: 30_000 });

  await page.getByLabel('Email address').fill(email);
  await submit.click();

  // Assert the code stage before reading the mailbox, so a failure says "the form
  // did not advance" rather than "no mail arrived" — very different problems. And
  // surface whatever the form said, or the cause (rate limit, bot check,
  // validation) is hidden behind a bare "heading not found".
  const heading = page.getByRole('heading', { name: /enter your code/i });
  try {
    await expect(heading).toBeVisible({ timeout: 20_000 });
  } catch (err) {
    const alerts = await page.getByRole('alert').allTextContents();
    throw new Error(
      `Sign-in did not reach the code stage for ${email}.` +
        (alerts.filter(Boolean).length ? ` Form said: ${alerts.join(' | ')}` : ' No error shown.'),
      { cause: err },
    );
  }

  const code = await readOtp(email);

  // The OTP input is six single-character boxes; focusing the first and typing
  // fills them all, because the group forwards each character onward.
  await page.getByLabel('Digit 1 of 6').click();
  await page.keyboard.type(code, { delay: 30 });

  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
}
