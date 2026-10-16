import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { sendNotificationEmail } from './send';
import type { EmailKind } from './templates';

export type DrainResult = { claimed: number; sent: number; failed: number; skipped: number };

/**
 * Drain the outbox.
 *
 * `claim_email_batch` marks rows `sending` under `FOR UPDATE SKIP LOCKED`, so
 * two overlapping cron invocations cannot claim the same row and send the same
 * mail twice. Everything after that point is per-row and independent: one bad
 * address must not strand the rest of the batch.
 *
 * Sent sequentially rather than with `Promise.all`. A burst of parallel requests
 * is exactly what Resend's rate limiter reacts to, and the drain runs every few
 * minutes — there is nothing to gain by being in a hurry.
 */
export async function drainEmailOutbox(limit = 25): Promise<DrainResult> {
  const supabase = createAdminClient();

  const { data, error } = await supabase.rpc('claim_email_batch', { p_limit: limit });
  if (error) {
    console.error('[email.drain] could not claim a batch:', error.message);
    return { claimed: 0, sent: 0, failed: 0, skipped: 0 };
  }

  const rows = (data ?? []) as Array<{
    id: number;
    email: string;
    kind: EmailKind;
    subject: string;
    body: string | null;
    url: string | null;
    attempts: number;
  }>;

  const result: DrainResult = { claimed: rows.length, sent: 0, failed: 0, skipped: 0 };

  for (const row of rows) {
    const outcome = await sendNotificationEmail(row.email, {
      kind: row.kind,
      subject: row.subject,
      body: row.body,
      url: row.url,
    });

    if (outcome.ok) {
      await supabase.rpc('mark_email_sent', { p_id: row.id });
      result.sent += 1;
      continue;
    }

    if (!outcome.retryable) {
      // Permanent — an unconfigured key, a rejected address, an unverified
      // domain. Marked failed immediately rather than cycling through five
      // backoffs, which would make the queue look busy while achieving nothing.
      await supabase.rpc('mark_email_abandoned', { p_id: row.id, p_error: outcome.error });
      result.skipped += 1;
      continue;
    }

    await supabase.rpc('mark_email_failed', { p_id: row.id, p_error: outcome.error });
    result.failed += 1;
  }

  return result;
}
