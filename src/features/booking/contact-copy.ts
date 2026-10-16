import type { BookingStatus } from './schemas';

/**
 * What the contact panel says when it has no details to show — for every state
 * a booking can be in, from both sides.
 *
 * It used to have one sentence per side, written for `pending`: a scholar
 * reading an enquiry they had *declined* was still told "You will see their phone
 * and email as soon as you accept", which offers an action that no longer exists
 * and implies the details might still arrive. The gate itself never changed
 * (`booking_contact()` returns nothing until `contact_unlocked_at` is set, PRD
 * TS-1); only the explanation was stale.
 *
 * Pure, so `tests/unit/booking-contact-copy.test.ts` can walk every status.
 */

export type ContactCopy = { title: string; body: string };

export function lockedContactCopy(input: {
  status: BookingStatus;
  /** `contact_unlocked_at` is set — the details *were* released. */
  contactUnlocked: boolean;
  viewerIsScholar: boolean;
  counterpartyName: string;
}): ContactCopy {
  const { status, contactUnlocked, viewerIsScholar, counterpartyName } = input;

  // Released, but `booking_contact()` returned nothing: the other account has
  // been closed (or the read failed). Never "hidden" — that would misstate the
  // gate — and never a promise that they will appear.
  if (contactUnlocked) {
    return {
      title: 'Contact details unavailable',
      body: 'They were shared when this enquiry was accepted, but cannot be shown now — the other account may have been closed. Please reload if you think this is a mistake.',
    };
  }

  const yours = viewerIsScholar
    ? 'Neither of you saw the other’s phone or email.'
    : 'Yours stayed private, and so did theirs.';

  switch (status) {
    case 'pending':
      return {
        title: 'Contact details are hidden',
        body: viewerIsScholar
          ? 'You will see their phone and email as soon as you accept. Yours stays private until then too.'
          : `Neither of you can see the other’s details until ${counterpartyName} accepts. That protects you both from cold-calling.`,
      };
    case 'declined':
      return {
        title: 'Contact details were not shared',
        body: viewerIsScholar
          ? `You declined this enquiry, so no contact details were exchanged. ${yours}`
          : `${counterpartyName} declined this enquiry, so no contact details were exchanged. ${yours}`,
      };
    case 'expired':
      return {
        title: 'Contact details were not shared',
        body: viewerIsScholar
          ? `This enquiry expired without a reply, so no contact details were exchanged. ${yours}`
          : `This enquiry expired before ${counterpartyName} replied, so no contact details were exchanged. ${yours}`,
      };
    case 'cancelled':
      return {
        title: 'Contact details were not shared',
        body: `This enquiry was cancelled before it was accepted, so no contact details were exchanged. ${yours}`,
      };
    default:
      // accepted / confirmed / in_progress / completed / no_show all pass through
      // `accepted`, whose trigger stamps `contact_unlocked_at` — so this branch is
      // unreachable through the state machine. It still has to say something true.
      return {
        title: 'Contact details were not shared',
        body: `Contact details are shared only when an enquiry is accepted, and this one has no record of that. ${yours}`,
      };
  }
}
