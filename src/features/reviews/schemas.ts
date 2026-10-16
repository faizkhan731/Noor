import { z } from 'zod';

/**
 * Schemas and constants, kept out of `actions.ts`.
 *
 * **A `'use server'` file may only export async functions.** `submitReviewSchema`
 * and `REPORT_REASONS` were exported from `actions.ts` for two milestones and did
 * no harm only because nothing had yet imported that module into a bundle where
 * Next runs the check. When something does, the page 500s with
 * `A "use server" file can only export async functions, found object`, thrown at
 * module evaluation of an SSR chunk — so the stack names a Turbopack chunk rather
 * than the export, and the visible symptom is an unrelated form on the same page
 * quietly doing nothing. That happened in this codebase; see
 * `features/moderation/schemas.ts` for the full account.
 *
 * The same split already exists in `features/{auth,booking,onboarding,requests,account}`.
 */

const dimension = z.coerce.number().int().min(1).max(5).nullable().optional();

export const submitReviewSchema = z.object({
  bookingId: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  knowledge: dimension,
  punctuality: dimension,
  communication: dimension,
  conduct: dimension,
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().max(2000).optional(),
});

/**
 * Why someone reports a review.
 *
 * `safeguarding` is the one that matters: choosing it routes the report to the
 * admin-only partition (`reports.is_safeguarding`), and that decision is taken
 * from the reporter's own choice rather than from a moderator's later reading.
 */
export const REPORT_REASONS = [
  { value: 'inaccurate', label: 'Factually inaccurate' },
  { value: 'abusive', label: 'Abusive or offensive' },
  { value: 'not_a_customer', label: 'This person was never my student or client' },
  { value: 'spam', label: 'Spam or advertising' },
  { value: 'safeguarding', label: 'Concerns a child’s safety' },
] as const;

export type ReviewReportReason = (typeof REPORT_REASONS)[number]['value'];

/**
 * Derived from `REPORT_REASONS` rather than retyped.
 *
 * The two used to be separate literal lists in the same file, so a reason added to
 * the picker would have been rejected by the action with a validation error and no
 * obvious cause.
 */
export const reportReviewSchema = z.object({
  reviewId: z.string().uuid(),
  reason: z.enum(
    REPORT_REASONS.map((r) => r.value) as [ReviewReportReason, ...ReviewReportReason[]],
  ),
  details: z.string().trim().max(1000).optional(),
});

export const replyToReviewSchema = z.object({
  reviewId: z.string().uuid(),
  reply: z.string().trim().min(2).max(2000),
});
