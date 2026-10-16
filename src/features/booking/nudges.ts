import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { getAlternativesForBooking } from './alternatives';
import { seekerNudgeCopy } from './alternatives-rank';

/**
 * The unanswered-enquiry reminders (docs/03 UF-1), run by the maintenance cron.
 *
 *   48h — `nudge_pending_scholars()` reminds the scholar. Entirely in SQL: one
 *         statement claims the markers and writes the notifications, and the
 *         email follows from the outbox trigger, which honours the recipient's
 *         email preference (0025).
 *   72h — `seeker_nudges_due()` lists the seekers still waiting; the
 *         suggestions are chosen here, through the same `search_scholars()` path
 *         the enquiry page uses; `record_seeker_nudge()` then claims the marker
 *         and writes the notification in one call.
 *
 * "Exactly once" is the database's job, not this function's: both writes claim a
 * `(booking_id, kind)` primary key with `on conflict do nothing`, so a repeated
 * or overlapping run sends nothing twice (migration 0045,
 * `supabase/tests/booking_nudges.test.sql`). The cost of two runs overlapping is
 * one wasted search per booking, never a second message.
 */

export type NudgeResult = {
  scholarsNudged: number;
  seekersNudged: number;
  errors: string[];
};

export async function runBookingNudges(): Promise<NudgeResult> {
  const supabase = createAdminClient();
  const errors: string[] = [];

  const scholars = await supabase.rpc('nudge_pending_scholars');
  if (scholars.error) errors.push(`nudge_pending_scholars: ${scholars.error.message}`);

  let seekersNudged = 0;
  const due = await supabase.rpc('seeker_nudges_due');
  if (due.error) errors.push(`seeker_nudges_due: ${due.error.message}`);

  // Sequential: each one runs two or three small searches, and nothing about a
  // once-a-day job benefits from fanning them out against the database.
  for (const row of due.data ?? []) {
    try {
      const alternatives = await getAlternativesForBooking(supabase, row.booking_id);
      if (!alternatives) continue;

      const copy = seekerNudgeCopy({
        scholarName: row.scholar_name,
        serviceName: alternatives.serviceName,
        alternatives: alternatives.scholars,
      });

      const { data: sent, error } = await supabase.rpc('record_seeker_nudge', {
        p_booking_id: row.booking_id,
        p_title: copy.title,
        p_body: copy.body,
        // Straight to the suggestions, which the enquiry page shows for a pending
        // enquiry past 72 hours (`showsAlternatives`).
        p_url: `/dashboard/requests/${row.booking_id}#alternatives`,
        p_data: { alternatives: alternatives.scholars.map((s) => s.slug) },
      });

      if (error) errors.push(`record_seeker_nudge ${row.reference}: ${error.message}`);
      else if (sent) seekersNudged += 1;
    } catch (err) {
      // One booking's failure must not strand the rest of the batch.
      errors.push(`seeker nudge ${row.reference}: ${err instanceof Error ? err.message : err}`);
    }
  }

  return { scholarsNudged: scholars.data ?? 0, seekersNudged, errors };
}
