export const ERROR_CODES = [
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'VALIDATION',
  'RATE_LIMITED',
  'BOT_CHECK',
  'NOT_FOUND',
  'CONFLICT',
  'ILLEGAL_TRANSITION',
  'UPLOAD_FAILED',
  'INTERNAL',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export type ActionError = {
  code: ErrorCode;
  message: string;
  /** Field-level messages, keyed by form field name. */
  fields?: Record<string, string[]>;
};

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ActionError };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail(
  code: ErrorCode,
  message: string,
  fields?: Record<string, string[]>,
): ActionResult<never> {
  return { ok: false, error: { code, message, fields } };
}

/**
 * Messages safe to show a user.
 *
 * Errors are returned as values, never thrown across the RSC boundary: a thrown
 * error becomes an opaque digest in production, which tells the user nothing and
 * loses the field-level detail a form needs.
 */
export const DEFAULT_MESSAGES: Record<ErrorCode, string> = {
  UNAUTHENTICATED: 'Please sign in to continue.',
  FORBIDDEN: 'You do not have permission to do that.',
  VALIDATION: 'Please check the highlighted fields.',
  RATE_LIMITED: 'That is a few too many attempts. Please wait a little and try again.',
  BOT_CHECK: 'We could not verify that you are human. Please refresh and try again.',
  NOT_FOUND: 'We could not find that.',
  CONFLICT: 'That has already been done.',
  ILLEGAL_TRANSITION: 'That change is not allowed from the current state.',
  UPLOAD_FAILED: 'The upload did not complete. Please try again.',
  INTERNAL: 'Something went wrong on our side. Please try again.',
};
