import 'server-only';

import { createClient } from '@/lib/supabase/server';

import { savedSearchHref, type SavedQuery } from './saved-query';

/**
 * Saved searches — the per-user reads (docs/10 §2, migration 0048).
 *
 * `saved_searches` had a policy and a grant since 0005/0006/0010 and nothing in
 * the product touched it, like `bookmarks` before it. Everything here reads
 * through `createClient()` — the viewer's own rows under `saved_searches_own` —
 * so callers render inside `<Suspense>`.
 */

export type SavedSearchView = {
  id: string;
  label: string;
  href: string;
  notify: boolean;
  createdAt: string;
  lastNotifiedAt: string | null;
};

export async function getSavedSearches(userId: string): Promise<SavedSearchView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('saved_searches')
    .select('id, label, query, notify, created_at, last_notified_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[getSavedSearches]', error.message);
    return [];
  }

  return (data ?? []).map((r) => ({
    id: r.id,
    label: r.label ?? 'Saved search',
    href: savedSearchHref(r.query as SavedQuery),
    notify: r.notify,
    createdAt: r.created_at,
    lastNotifiedAt: r.last_notified_at,
  }));
}

/** The viewer's saved search equal to `query`, if any — so the button can say "Saved". */
export async function findSavedSearch(
  userId: string,
  query: SavedQuery,
): Promise<{ id: string; notify: boolean } | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('saved_searches')
    .select('id, notify')
    .eq('user_id', userId)
    .eq('query', JSON.stringify(query))
    .maybeSingle();
  return data ?? null;
}
