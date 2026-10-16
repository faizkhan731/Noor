import { z } from 'zod';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(254)
  .email('Please enter a valid email address.');

/**
 * E.164 without the leading `+`, which is what GoTrue expects on the wire.
 *
 * Deliberately permissive about *shape* and strict about *characters*: numbering
 * plans differ by country and a regex tuned to one of them silently locks out
 * users from another. Spaces, dashes and brackets are stripped before validation
 * because people paste numbers as they read them, and rejecting `+91 98200 11223`
 * for its spaces teaches nothing.
 */
export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()\-.]/g, '').replace(/^\+/, ''))
  .refine((v) => /^[1-9]\d{7,14}$/.test(v), 'Enter a valid phone number, including country code.');

/**
 * One channel or the other, never both and never neither.
 *
 * A union rather than two optional fields: optional-and-optional lets
 * `{}` through validation and pushes "but which one?" into the handler, where it
 * becomes a runtime branch nobody tests. Here the type itself carries the answer.
 */
const channel = z.union([
  z.object({ channel: z.literal('email'), email: emailSchema }),
  z.object({ channel: z.literal('phone'), phone: phoneSchema }),
]);

export const requestOtpSchema = z.intersection(
  channel,
  z.object({
    next: z.string().max(512).optional(),
    turnstileToken: z.string().max(4096).optional(),
  }),
);

export const verifyOtpSchema = z.intersection(
  channel,
  z.object({
    token: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Enter the 6-digit code we sent you.'),
    next: z.string().max(512).optional(),
  }),
);

export const googleSignInSchema = z.object({
  next: z.string().max(512).optional(),
});

/**
 * Role selection.
 *
 * The enum contains only `seeker` and `scholar`. `moderator` and `admin` are
 * absent by construction, so privilege escalation through this action is not a
 * check someone can forget to write — it is unrepresentable in the input type
 * (docs/09 §5). RLS on `user_roles` blocks it a second time.
 */
export const selectRoleSchema = z.object({
  role: z.enum(['seeker', 'scholar']),
  next: z.string().max(512).optional(),
});

export type RequestOtpInput = z.infer<typeof requestOtpSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type SelectRoleInput = z.infer<typeof selectRoleSchema>;
