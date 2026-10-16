/**
 * Why a verification was refused, in the words the scholar is shown.
 *
 * A pure module with no `server-only` and no `'use server'`, because three very
 * different callers need it: the staff decision form (client), the scholar's
 * status panel (server), and the unit test for the panel. It used to be exported
 * from `actions.ts` — a `'use server'` module, so importing the labels dragged
 * `server-only` in behind them and any test that touched them failed to load.
 * Same division as `lib/auth/roles.ts` against `session.ts`.
 *
 * `verification_requests_reason_code_check` in the database and `decideSchema`
 * in `actions.ts` both list these values independently. All three must agree.
 */
export const REASON_CODES = [
  { value: 'illegible', label: 'Illegible or unreadable' },
  { value: 'name_mismatch', label: 'Name does not match the document' },
  { value: 'expired', label: 'Document has expired' },
  { value: 'unverifiable_institution', label: 'Institution could not be verified' },
  { value: 'suspected_forgery', label: 'Suspected forgery' },
] as const;

export type ReasonCode = (typeof REASON_CODES)[number]['value'];
