import { cacheLife, cacheTag } from 'next/cache';

import { publicDb } from '@/lib/supabase/public';

/**
 * Every active city and state, as the hero's "City or state" field suggests them.
 *
 * The field is free text resolved by `features/search/resolve.ts`, which accepts
 * "Lucknow, Uttar Pradesh" as well as a bare state name — so these strings are
 * exactly what it parses. Cities come first, busiest first, because that is the
 * likelier intent; states follow alphabetically.
 *
 * Read here rather than borrowed from `features/search`: a feature never imports
 * a sibling, and this is two small, cached, public reads.
 */
export async function getPlaceSuggestions(): Promise<string[]> {
  'use cache';
  cacheLife('days');
  cacheTag('cities', 'catalogue');
  const [cities, states] = await Promise.all([
    publicDb
      .from('cities')
      .select('name, scholar_count, states(name)')
      .eq('is_active', true)
      .order('scholar_count', { ascending: false })
      .order('name')
      .limit(2000),
    publicDb.from('states').select('name').eq('is_active', true).order('name'),
  ]);

  if (cities.error) console.error('[getPlaceSuggestions]', cities.error.message);
  if (states.error) console.error('[getPlaceSuggestions]', states.error.message);

  const places = [
    // "Delhi, Delhi" says nothing twice; the bare name resolves to the city.
    ...(cities.data ?? []).map((c) =>
      c.states?.name && c.states.name !== c.name ? `${c.name}, ${c.states.name}` : c.name,
    ),
    ...(states.data ?? []).map((s) => s.name),
  ];
  return [...new Set(places)];
}
