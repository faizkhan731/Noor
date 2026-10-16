import { VERIFICATION_LEVELS, type VerificationLevel } from '@/config/site';
import { formatDayShort } from '@/lib/format/date';

import { REASON_CODES } from './reason-codes';

/**
 * The scholar's side of verification, decided in one pure function.
 *
 * Five request statuses times "have they uploaded anything" times the level they
 * already hold is more branching than a template carries legibly, and two of the
 * combinations are traps:
 *
 *   - `info_requested` reads like "act now", but the request is still *open*, so
 *     a second submission is refused by the `one_open_request_per_scholar`
 *     EXCLUDE constraint. The action there is to add documents, not to resubmit.
 *   - `pending` and `info_requested` are the only statuses the withdraw policy
 *     accepts (`verification_requests_owner_withdraw`), so offering the button
 *     anywhere else produces a write that RLS silently discards.
 *
 * Deciding it here means the card, the buttons and the test read from one source
 * instead of drifting apart — the same reason `steps.ts` owns the wizard shape.
 */

export type VerificationPanelView = {
  tone: 'neutral' | 'info' | 'success' | 'danger';
  headline: string;
  detail: string;
  /** True when `submitVerification` would be accepted. */
  canSubmit: boolean;
  /** True when `withdrawVerification` would be accepted. */
  canWithdraw: boolean;
};

/** Structural, not `MyVerification`, so this stays independent of the query layer. */
type VerificationState = {
  requestId: string | null;
  status: string | null;
  submittedAt: string | null;
  reason: string | null;
  reasonCode: string | null;
  level: string;
  documentCount: number;
};

/** The level `submitVerification` asks for. */
const REQUESTED_RANK = VERIFICATION_LEVELS.document_verified.rank;

function levelOf(level: string): VerificationLevel {
  return level in VERIFICATION_LEVELS ? (level as VerificationLevel) : 'unverified';
}

function documentsOnFile(count: number): string {
  return `${count} document${count === 1 ? '' : 's'} on file.`;
}

/**
 * A staff decision carries a free-text reason, a reason code, or neither.
 *
 * The code is the one guaranteed to be present on a rejection
 * (`verification.decide` refuses a rejection without one), so it is the fallback
 * when nobody typed an explanation.
 */
function decisionReason(state: VerificationState): string | null {
  if (state.reason) return state.reason;
  const code = REASON_CODES.find((r) => r.value === state.reasonCode);
  return code ? code.label : null;
}

function submittedOn(submittedAt: string | null): string {
  if (!submittedAt) return 'Submitted.';
  // Through `lib/format/date`, which pins the zone. This is the sentence a scholar
  // reads while waiting, so a submission made late in the evening must not appear to
  // have happened the day before.
  const date = formatDayShort(submittedAt);
  return date ? `Submitted ${date}.` : 'Submitted.';
}

export function buildVerificationPanel(state: VerificationState): VerificationPanelView {
  const level = levelOf(state.level);
  const hasDocuments = state.documentCount > 0;
  // Nothing to send is not a failure state, it is the first step — so the button
  // is offered and disabled rather than hidden, and the detail says why.
  const couldSubmit = hasDocuments && VERIFICATION_LEVELS[level].rank < REQUESTED_RANK;

  switch (state.status) {
    case 'pending':
      return {
        tone: 'info',
        headline: 'Under review',
        detail: `${submittedOn(state.submittedAt)} A person checks every request by hand, usually within 48 hours. We will let you know either way.`,
        canSubmit: false,
        canWithdraw: state.requestId !== null,
      };

    case 'info_requested': {
      const reason = decisionReason(state);
      return {
        tone: 'info',
        headline: 'We need a little more',
        detail: reason
          ? `${reason} Add what is missing to your documents — your place in the queue is kept.`
          : 'Add the missing paperwork to your documents — your place in the queue is kept.',
        // The request is still open, so a second one cannot be created.
        canSubmit: false,
        canWithdraw: state.requestId !== null,
      };
    }

    case 'approved':
      return {
        tone: 'success',
        headline: VERIFICATION_LEVELS[level].label,
        detail: `${VERIFICATION_LEVELS[level].explains} ${documentsOnFile(state.documentCount)}`,
        // Normally false: an approval lands the scholar at or above the level
        // asked for. Kept honest rather than hard-coded, so a partial approval
        // still offers the way forward.
        canSubmit: couldSubmit,
        canWithdraw: false,
      };

    case 'rejected': {
      const reason = decisionReason(state);
      return {
        tone: 'danger',
        headline: 'We could not verify your documents',
        detail: reason
          ? `${reason} Replace or add to your documents and submit again.`
          : 'Replace or add to your documents and submit again.',
        canSubmit: couldSubmit,
        canWithdraw: false,
      };
    }

    case 'withdrawn':
      return {
        tone: 'neutral',
        headline: 'Withdrawn',
        detail: `You withdrew your last request. ${
          hasDocuments
            ? 'Submit again whenever you are ready.'
            : 'Upload a certificate to start again.'
        }`,
        canSubmit: couldSubmit,
        canWithdraw: false,
      };

    default:
      return {
        tone: 'neutral',
        headline: 'Not submitted yet',
        detail: hasDocuments
          ? `${documentsOnFile(state.documentCount)} Send them for review and a person will check them by hand, usually within 48 hours.`
          : 'Upload a certificate first — an ijazah, a degree, or an institutional letter. Nothing is public, and only Noor staff can open it.',
        canSubmit: couldSubmit,
        canWithdraw: false,
      };
  }
}
