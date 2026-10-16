import { siteConfig } from '@/config/site';
import { EmailLayout } from './layout';

/**
 * One template per notification kind.
 *
 * The body text comes from the notification itself rather than being written
 * again here, and that is a correctness property, not laziness. The in-app
 * notification is already written to respect PRD TS-1 — no phone number, no
 * email address before a booking is accepted. Composing a *different* sentence
 * for the email would be a second place for that rule to be got wrong, in the
 * one channel that leaves our control the moment it is sent.
 *
 * What each template adds is the framing: what happened, why it matters, and
 * what to do next.
 */

export type EmailKind =
  'booking_request' | 'booking_update' | 'message' | 'review' | 'verification' | 'system';

export type EmailInput = {
  kind: EmailKind;
  /** The notification title. */
  subject: string;
  /** The notification body, already TS-1 safe. */
  body: string | null;
  /** Relative path from the notification, e.g. `/dashboard/requests/…`. */
  url: string | null;
};

/** Absolute, because a relative href in an email resolves against the client. */
function absolute(url: string | null): string {
  if (!url) return siteConfig.url;
  return url.startsWith('http') ? url : `${siteConfig.url}${url}`;
}

const COPY: Record<
  EmailKind,
  { heading: (subject: string) => string; cta: string; reason: string }
> = {
  booking_request: {
    heading: () => 'You have a new enquiry',
    cta: 'Read the enquiry',
    reason: 'You received this because a seeker sent you an enquiry on Noor.',
  },
  booking_update: {
    heading: (s) => s,
    cta: 'Open the enquiry',
    reason: 'You received this because you are part of this engagement on Noor.',
  },
  message: {
    heading: () => 'You have a new message',
    cta: 'Open the conversation',
    reason: 'You received this because someone messaged you on Noor.',
  },
  review: {
    heading: (s) => s,
    cta: 'Read the review',
    reason: 'You received this because a completed engagement was reviewed.',
  },
  verification: {
    heading: (s) => s,
    cta: 'Open your profile',
    reason: 'You received this because it affects your verification on Noor.',
  },
  system: {
    heading: (s) => s,
    cta: 'Open Noor',
    reason: 'You received this because it affects your Noor account.',
  },
};

export function renderEmail({ kind, subject, body, url }: EmailInput) {
  const copy = COPY[kind] ?? COPY.system;
  const href = absolute(url);

  return (
    <EmailLayout
      preview={body ?? subject}
      heading={copy.heading(subject)}
      cta={{ label: copy.cta, href }}
      reason={copy.reason}
    >
      {/*
        A single paragraph carrying the notification's own words. Where the
        notification had no body, the subject already said everything.
      */}
      <p style={{ margin: 0 }}>{body ?? subject}</p>

      {kind === 'booking_request' && (
        <p style={{ margin: '14px 0 0' }}>
          Replying quickly matters more than replying at length — enquiries expire, and your
          response rate is shown on your profile.
        </p>
      )}

      {kind === 'message' && (
        <p style={{ margin: '14px 0 0' }}>
          We only email about a conversation once every half hour, however many messages arrive.
        </p>
      )}
    </EmailLayout>
  );
}

/**
 * The subject line, which is the only part most people read.
 *
 * Prefixed by kind rather than by "Noor:" — the sender name already says who it
 * is, and a prefix that repeats it wastes the characters a phone shows.
 */
export function subjectFor({ kind, subject }: Pick<EmailInput, 'kind' | 'subject'>): string {
  switch (kind) {
    case 'booking_request':
      return `New enquiry — ${subject}`;
    case 'message':
      return 'New message on Noor';
    default:
      return subject;
  }
}
