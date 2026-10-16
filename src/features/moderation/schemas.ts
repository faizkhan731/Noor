import { z } from 'zod';

import { REPORT_SUBJECT_TYPES } from './report-subjects';

/**
 * Why these are not in `actions.ts`.
 *
 * **A `'use server'` file may only export async functions.** Next validates that
 * when the module is pulled into a client reference graph, and the failure is
 * severe and badly localised: the page 500s with
 * `A "use server" file can only export async functions, found object`, thrown at
 * *module evaluation* of an SSR chunk — so the stack names a Turbopack chunk, not
 * the offending export, and the page that breaks is whichever one happened to
 * import the action.
 *
 * `resolveReportSchema` and `suspendSchema` lived in `actions.ts` for two
 * milestones without incident because nothing had yet imported that module into a
 * bundle where the check runs. Adding `ReportControl` to the scholar profile did,
 * and the symptom was that the *enquiry* form on that page silently stopped
 * working — no console error, just a 500 on the action POST. Two E2E specs caught
 * it; nothing else did, and the build was clean throughout.
 *
 * So: schemas and constants live here, actions live in `actions.ts`, and the same
 * split already exists in `features/{auth,booking,onboarding,requests,account}`.
 */

export const resolveReportSchema = z.object({
  reportId: z.string().uuid(),
  status: z.enum(['actioned', 'dismissed', 'escalated']),
  resolution: z.string().trim().max(1000).optional(),
  /** Hide the reported review as part of actioning it. */
  hideSubject: z.boolean().default(false),
});

/**
 * Suspend or restore, in one action.
 *
 * `reason` is required to suspend and meaningless to restore, which is why the
 * rule is a `superRefine` rather than a required field: the two copies of this
 * action that existed before disagreed exactly here — one required a reason
 * always, so `Restore` failed Zod validation, and the other made it optional and
 * re-checked it inside the handler. Stating it once, in the schema, means the
 * client and the server cannot drift, and the error arrives on the `reason` field
 * where the form can show it.
 *
 * `suspend_user()` (0017/0036) writes whatever it is given into the audit row, so
 * a suspension nobody can explain later is a suspension the next person on shift
 * reverses.
 */
export const suspendSchema = z
  .object({
    userId: z.string().uuid(),
    reason: z.string().trim().max(500).optional(),
    suspend: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.suspend && (value.reason ?? '').length < 3) {
      ctx.addIssue({
        code: 'custom',
        path: ['reason'],
        message: 'A reason is recorded in the audit log and shown to the account holder.',
      });
    }
  });

export const hideReviewSchema = z.object({
  reviewId: z.string().uuid(),
  hidden: z.boolean(),
  reason: z.string().trim().max(300).optional(),
});

/**
 * Take a request off the board, or put it back (migration 0046).
 *
 * The same shape as `suspendSchema` and for the same reason: a reason is
 * required to take something down — it is the only record of *why*, and it is
 * kept in the audit row rather than on the request, which its owner can read —
 * and is meaningless to restore. `moderate_request()` refuses a takedown without
 * one too, so this is the error message rather than the rule.
 */
export const moderateRequestSchema = z
  .object({
    requestId: z.string().uuid(),
    remove: z.boolean(),
    reason: z.string().trim().max(500).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.remove && (value.reason ?? '').length < 3) {
      ctx.addIssue({
        code: 'custom',
        path: ['reason'],
        message: 'Say why — it is recorded in the audit log. The poster is not shown it.',
      });
    }
  });

export const resolveContactMessageSchema = z.object({
  messageId: z.string().uuid(),
  status: z.enum(['actioned', 'dismissed']),
  resolution: z.string().trim().max(1000).optional(),
});

// The subject list and its nouns live in ./report-subjects.ts, which has no zod
// import, so the client-side `ReportControl` can name its button without pulling
// the validator into every page that offers a report.
export {
  REPORT_SUBJECT_NOUNS,
  REPORT_SUBJECT_TYPES,
  reportButtonName,
  type ReportSubjectType,
} from './report-subjects';

export const reportSubjectSchema = z.object({
  subjectType: z.enum(REPORT_SUBJECT_TYPES),
  subjectId: z.string().max(120),
  reason: z.string().trim().min(3).max(200),
  details: z.string().trim().max(1000).optional(),
  isSafeguarding: z.boolean().default(false),
});
