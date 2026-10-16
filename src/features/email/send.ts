import 'server-only';

import { render, toPlainText } from '@react-email/render';
import { Resend } from 'resend';

import { siteConfig } from '@/config/site';
import { renderEmail, subjectFor, type EmailInput } from './templates';

/**
 * Sending, kept behind one function so the outbox drain never touches Resend's
 * API shape directly.
 *
 * **Fails open, unlike everything else in this codebase.** Turnstile and the
 * rate limiter fail closed because a missing bot check is a security hole. A
 * missing email is not: the in-app notification is the primary channel and the
 * email is the courtesy that brings someone back to it. So an unconfigured
 * `RESEND_API_KEY` logs once and reports the row as skipped rather than
 * retrying it four more times and then marking it permanently failed.
 */

export type SendResult = { ok: true } | { ok: false; error: string; retryable: boolean };

let client: Resend | null = null;
let warned = false;

function resend(): Resend | null {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (!warned) {
      console.warn('[email] RESEND_API_KEY is not set — notification email is disabled.');
      warned = true;
    }
    return null;
  }
  client ??= new Resend(key);
  return client;
}

/** `Noor <salam@noor.example>` — a display name, so it reads as a person's inbox. */
function fromAddress(): string {
  const configured = process.env.RESEND_FROM_EMAIL;
  if (configured) return configured;
  return `${siteConfig.name} <notifications@${new URL(siteConfig.url).hostname}>`;
}

export async function sendNotificationEmail(to: string, input: EmailInput): Promise<SendResult> {
  const api = resend();
  if (!api) return { ok: false, error: 'RESEND_API_KEY not configured', retryable: false };

  const element = renderEmail(input);
  const html = await render(element);
  // A text/plain alternative is not optional. Without one, spam filters score
  // the message worse and anyone reading in a text client gets nothing at all.
  const text = toPlainText(html);

  try {
    const { error } = await api.emails.send({
      from: fromAddress(),
      to,
      subject: subjectFor(input),
      html,
      text,
      headers: {
        // Even for transactional mail: Gmail and Outlook surface a one-click
        // unsubscribe when this is present, and a person who wants out taking
        // the easy route is far better for the sending domain than the same
        // person reaching for "report spam".
        'List-Unsubscribe': `<${siteConfig.url}/dashboard/settings>`,
      },
    });

    if (error) {
      // 4xx from Resend means the request itself is wrong — a malformed address,
      // an unverified domain. Retrying will not fix it and repeated attempts on
      // bad addresses are what damages a sending reputation.
      const status = (error as { statusCode?: number }).statusCode ?? 0;
      return {
        ok: false,
        error: `${status} ${error.message ?? 'unknown'}`,
        retryable: status === 0 || status >= 500 || status === 429,
      };
    }

    return { ok: true };
  } catch (err) {
    // Network-level: worth retrying.
    return { ok: false, error: err instanceof Error ? err.message : String(err), retryable: true };
  }
}
