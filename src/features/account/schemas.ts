import { z } from 'zod';

/**
 * The phrase a user types to confirm erasure.
 *
 * Defined once and imported by both the form and the action. Two copies would
 * drift, and the failure mode of drift here is a confirmation control that can
 * never be satisfied.
 */
export const DELETE_CONFIRMATION = 'delete my account';

/**
 * Typing the phrase is the whole safeguard.
 *
 * There is no undo — that is the point of the feature — so the gesture that
 * triggers it should be impossible to perform by accident, including on a shared
 * or borrowed phone. A checkbox is not that.
 *
 * Comparison happens inside `refine` rather than through `.trim().toLowerCase()`
 * transforms, so the schema's input type stays `string`. A transform chain here
 * narrows the inferred input to the literal itself, which makes the action
 * impossible to call with a user-typed value.
 */
export const eraseAccountSchema = z.object({
  confirmation: z
    .string()
    .refine(
      (v) => v.trim().toLowerCase() === DELETE_CONFIRMATION,
      `Type "${DELETE_CONFIRMATION}" exactly to confirm.`,
    ),
});

/** The opt-out every notification email links to. */
export const emailPreferenceSchema = z.object({
  enabled: z.boolean(),
});
