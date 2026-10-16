import { expect, test as setup, type Page } from '@playwright/test';

import { ROLES, storageStateFor } from './support/roles';
import { signInThroughUi } from './support/sign-in';

/**
 * Sign in once per role and save the cookies.
 *
 * Playwright's setup-project pattern: the specs depend on this, so a single OTP
 * round trip per role is amortised across the whole suite instead of paid per
 * test.
 *
 * The sign-in itself is the real flow — request a code, read it out of Mailpit,
 * type it. See `support/mail.ts` for why forging a session would have been the
 * weaker choice. It lives in `support/sign-in.ts` because one spec needs a session
 * of its own rather than a shared fixture; the reasoning is there.
 */
async function signIn(page: Page, email: string) {
  await signInThroughUi(page, email);

  // And landed where the role says, not merely *somewhere* (UF-5: `next` →
  // incomplete onboarding → role home). This used to be left unasserted on the
  // grounds that several destinations are legitimate — which is exactly how a
  // real bug hid here: `router.refresh()` ran before `router.replace()`, so the
  // proxy bounced everyone off `/login` to `/` and every role-based destination
  // was discarded. "Not on /login" was true the whole time.
  // Where sign-in *sends* you, not merely that it sent you somewhere.
  //
  // Two destinations are legitimate and which one applies depends on live data:
  // an un-onboarded user gets the role chooser, an onboarded one gets their role
  // home (UF-5). Pinning either alone makes this fail the moment somebody
  // finishes onboarding on the shared local database — which is exactly what
  // happened. So assert the set, and assert what must never happen.
  //
  // The "must never" is the real guard. The bug this exists for was
  // `router.refresh()` running before `router.replace()`: the proxy bounced
  // everyone off `/login` to `/` and every computed destination was discarded.
  // `/` is only ever correct for a seeker, so for the other two it is proof the
  // routing was thrown away.
  const allowed = LANDING[email];
  if (allowed) {
    await expect.poll(() => new URL(page.url()).pathname, { timeout: 20_000 }).toMatch(allowed);
  }
}

/**
 * Destinations sign-in may legitimately produce, per role. Seeker is omitted:
 * its role home is `/`, which is also the fallback a broken redirect lands on,
 * so an assertion there could not tell the two apart.
 */
const LANDING: Record<string, RegExp | undefined> = {
  'admin@example.test': /^\/(admin|onboarding\/role)/,
  'bilal@example.test': /^\/(dashboard|onboarding\/role)/,
};

for (const role of ROLES) {
  setup(`authenticate as ${role.name}`, async ({ page }) => {
    await signIn(page, role.email);
    await page.context().storageState({ path: storageStateFor(role.name) });
  });
}
