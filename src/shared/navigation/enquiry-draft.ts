/**
 * The enquiry draft — what the profile page's enquiry form restores on mount.
 *
 * Shared because two features write it. `features/booking` stashes the visitor's
 * own words before the sign-in detour; `features/requests` pre-fills it when a
 * seeker decides to hire someone who replied to their request, which is how a
 * request becomes a booking "through the door that already exists" (ADR-004).
 * Neither feature may import the other, so the shape lives here.
 *
 * sessionStorage, not the URL: the profile page is a cached static shell, and
 * reading search params there would make every profile dynamic.
 */
export const ENQUIRY_DRAFT_KEY = 'noor:enquiry-draft';

export type EnquiryDraft = {
  slug: string;
  serviceId: string;
  mode: string;
  startsOn: string;
  message: string;
};

/** Best effort: private mode can refuse storage, and a lost draft must never block navigation. */
export function stashEnquiryDraft(draft: EnquiryDraft): void {
  try {
    sessionStorage.setItem(ENQUIRY_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Storage refused. The visitor reaches the form empty, which is no worse than before.
  }
}
