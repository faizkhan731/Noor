import { join } from 'node:path';

/**
 * The seeded accounts the suite signs in as.
 *
 * `seeker@example.test` exists because every other seeded account also holds the
 * `scholar` role, and `readRoleClaim` resolves to the highest role held — so
 * without a seeker-only account there was no way to exercise a seeker journey
 * without first revoking somebody's scholar role. Added to the seed alongside
 * the staff accounts, which were also missing.
 */
export const ROLES = [
  { name: 'seeker', email: 'seeker@example.test' },
  { name: 'scholar', email: 'bilal@example.test' },
  { name: 'admin', email: 'admin@example.test' },
] as const;

export type RoleName = (typeof ROLES)[number]['name'];

/** Kept out of the repo — these files hold live session cookies. */
export function storageStateFor(role: RoleName | string): string {
  return join('tests/e2e/.auth', `${role}.json`);
}

/** A scholar the seed guarantees is listed, verified and has services. */
export const LISTED_SCHOLAR = {
  slug: 'hafiz-bilal-ahmed',
  name: 'Hafiz Bilal Ahmed',
} as const;

/**
 * The scholar the seed leaves waiting in the verification queue, with two
 * documents attached.
 *
 * `04-admin-verification.spec.ts` needs a real pending request to assert the
 * checklist gate at all, and for four milestones there wasn't one — so the spec
 * self-skipped that assertion on every run, invisibly, inside a green summary.
 * The row is created at the end of `supabase/seed.sql`; if this scholar is not in
 * the queue, the fixture is broken and the spec must fail loudly rather than skip.
 *
 * Deliberately **not** `LISTED_SCHOLAR`: `trust_rail.test.sql` and
 * `document_expiry.test.sql` both insert their own request for the
 * alphabetically-first scholar, and `one_open_request_per_scholar` would reject
 * theirs if the seed had claimed that scholar first.
 */
export const PENDING_VERIFICATION = {
  slug: 'hafiz-rashid-alam',
  name: 'Hafiz Rashid Alam',
} as const;

/**
 * Marks a row as belonging to one run.
 *
 * The specs write real bookings and messages into the seeded database, and the
 * suite does not reset between files. A per-run marker means an assertion can
 * find *its* enquiry rather than the one a previous run left behind.
 */
export function runMarker(label: string): string {
  return `e2e-${label}-${process.env.E2E_RUN_ID ?? 'local'}-${Date.now()}`;
}
