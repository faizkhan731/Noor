import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';

import { getCatalogue, resolveSearch, searchScholars } from './queries';
import { alertCopy, savedSearchHref, toRawParams, type SavedQuery } from './saved-query';
import { parseSearchParams } from './search-params';

/**
 * "Notify me on new matches" — the daily job behind every saved search with
 * `notify` on (docs/03 UF-1, docs/10 §2, migration 0048).
 *
 * A scholar is **new** for a saved search when they match it and were published
 * after the search's watermark: `last_notified_at`, or `created_at` before the
 * first alert. Each search is run exactly as the live page runs it — the same
 * parser, the same resolution, the same `search_scholars()` — sorted by most
 * recently published, so the newest matches are on the first page.
 *
 * The watermark moves to the moment this run **started**, not to when it
 * finished or to the newest match. A scholar published while the run is in
 * flight is then caught by the next run rather than skipped, and a scholar
 * already announced is never announced twice.
 *
 * `searchScholars` is deliberately the uncached path (it is not a Cache
 * Component), so a stale result set cannot hide a new scholar behind a watermark
 * that has already moved past them.
 *
 * service_role, because the job acts on many users and is none of them. The
 * cron route in front of it is the only thing standing between the internet and
 * this, which is why that route fails closed.
 */
export async function runSavedSearchAlerts(limit = 500): Promise<{
  checked: number;
  notified: number;
  errors: string[];
}> {
  const admin = createAdminClient();
  const runStartedAt = new Date().toISOString();
  const errors: string[] = [];

  const { data: rows, error } = await admin
    .from('saved_searches')
    .select('id, user_id, label, query, created_at, last_notified_at')
    .eq('notify', true)
    .order('created_at')
    .limit(limit);
  if (error) return { checked: 0, notified: 0, errors: [error.message] };

  const catalogue = await getCatalogue();
  let notified = 0;

  for (const row of rows ?? []) {
    try {
      const query = row.query as SavedQuery;
      const resolved = await resolveSearch(parseSearchParams(toRawParams(query)), catalogue);
      const { items } = await searchScholars(
        { ...resolved, filters: { ...resolved.filters, sort: 'recent', page: 1 } },
        catalogue,
      );
      // A scholar who saved a search they themselves match is not news to them.
      const candidates = items.filter((s) => s.id !== row.user_id);
      if (candidates.length === 0) continue;

      const since = row.last_notified_at ?? row.created_at;
      const { data: fresh, error: freshError } = await admin
        .from('scholars')
        .select('id')
        .in(
          'id',
          candidates.map((c) => c.id),
        )
        .gt('published_at', since);
      if (freshError) {
        errors.push(`${row.id}: ${freshError.message}`);
        continue;
      }
      const freshIds = new Set((fresh ?? []).map((f) => f.id));
      const matches = candidates.filter((c) => freshIds.has(c.id));
      if (matches.length === 0) continue;

      const label = row.label ?? 'your saved search';
      const { error: insertError } = await admin.from('notifications').insert({
        user_id: row.user_id,
        kind: 'system',
        ...alertCopy(
          label,
          matches.map((m) => m.fullName),
        ),
        url: savedSearchHref(query),
        data: { savedSearchId: row.id, matches: matches.map((m) => m.id) },
      });
      if (insertError) {
        errors.push(`${row.id}: ${insertError.message}`);
        continue;
      }

      const { error: markError } = await admin
        .from('saved_searches')
        .update({ last_notified_at: runStartedAt })
        .eq('id', row.id);
      if (markError) errors.push(`${row.id}: ${markError.message}`);
      notified += 1;
    } catch (err) {
      // One bad row must not stop everyone else's alerts.
      errors.push(`${row.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return { checked: rows?.length ?? 0, notified, errors };
}
