import { cacheLife, cacheTag } from 'next/cache';
import 'server-only';

import { publicDb } from '@/lib/supabase/public';
import type { PrayerCity } from './prayer-widget';

/**
 * Cities with real coordinates, for the prayer calculation.
 *
 * Goes through `prayer_cities()` because PostGIS geography is opaque over
 * PostgREST. Cities without a stored position are excluded by the function, so
 * this list never contains an entry that would silently compute the wrong times.
 */
export async function getPrayerCities(limit = 40): Promise<PrayerCity[]> {
  'use cache';
  cacheLife('days');
  cacheTag('cities');
  const { data, error } = await publicDb.rpc('prayer_cities', { p_limit: limit });

  if (error) {
    console.error('[getPrayerCities]', error.message);
    return [];
  }

  return (data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    stateName: c.state_name,
    lat: c.lat,
    lng: c.lng,
  }));
}
