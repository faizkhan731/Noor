/**
 * Mirrors the CHECK constraint on `reports.subject_type` (migrations 0005, 0046).
 *
 * One list, so `ReportControl` cannot be pointed at a subject the database would
 * refuse: a typo in a call site is a compile error rather than a 500 at the moment
 * somebody tries to report abuse.
 */
export const REPORT_SUBJECT_TYPES = [
  'scholar',
  'review',
  'message',
  'booking',
  'profile',
  'request',
] as const;

export type ReportSubjectType = (typeof REPORT_SUBJECT_TYPES)[number];

/**
 * What the reporter would call each subject, for the button's accessible name.
 *
 * The booking page carries two report buttons — one for the enquiry, one per
 * message — and both used to be named "Report", so a screen-reader user tabbing
 * through heard the same word twice with nothing to tell them apart. The name is
 * built from the subject type the control already receives, so no call site can
 * forget to supply one. A `scholar` is reported from their public profile, which
 * is what the reporter is looking at.
 */
export const REPORT_SUBJECT_NOUNS: Record<ReportSubjectType, string> = {
  scholar: 'profile',
  profile: 'profile',
  review: 'review',
  message: 'message',
  booking: 'enquiry',
  request: 'request',
};

/** "Report this enquiry" — the full accessible name of a `ReportControl` button. */
export function reportButtonName(subjectType: ReportSubjectType): string {
  return `Report this ${REPORT_SUBJECT_NOUNS[subjectType]}`;
}
