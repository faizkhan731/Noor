import { cacheLife } from 'next/cache';
import 'server-only';

import {
  fallbackVerse,
  isPresentable,
  parseVerseResponse,
  verseCandidates,
  verseUrl,
  type DailyVerse,
} from './verse';

/** The whole day's budget, across every candidate — a slow API must not hold up a prerender. */
const TIMEOUT_MS = 4_000;

/**
 * The āyah for an India calendar day, fetched on the server and cached.
 *
 * Keyed by `dateKey`, so every visitor gets the same āyah that day and the
 * browser never talks to the API (the CSP is unchanged by this). A successful
 * day is cached with `cacheLife('days')`; a failure caches the curated fallback
 * for `minutes` only, so an outage is retried rather than pinned for a day.
 */
export async function getVerseOfDay(dateKey: string): Promise<DailyVerse> {
  'use cache';
  const signal = AbortSignal.timeout(TIMEOUT_MS);

  try {
    for (const ayah of verseCandidates(dateKey)) {
      const res = await fetch(verseUrl(ayah), { signal, headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`AlQuran Cloud ${res.status}`);
      const verse = parseVerseResponse(await res.json(), ayah);
      // A body that is not the āyah we asked for is an API problem, not a property
      // of the day: treat it like an outage and retry soon.
      if (!verse) throw new Error(`AlQuran Cloud returned an unexpected body for ${ayah}`);
      if (isPresentable(verse)) {
        cacheLife('days');
        return verse;
      }
      // A correct āyah, but too long (or too short) to set well: try the next candidate.
    }
  } catch (error) {
    console.warn('[getVerseOfDay] falling back to the curated list:', (error as Error).message);
    cacheLife('minutes');
    return fallbackVerse(dateKey);
  }

  // Every candidate answered but none was presentable — deterministic, so cache it.
  cacheLife('days');
  return fallbackVerse(dateKey);
}
