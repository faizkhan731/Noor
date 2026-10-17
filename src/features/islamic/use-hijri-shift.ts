'use client';

import { anchorOffset } from './hijri';
import { indiaDateKey } from './india-date';
import { usePrayerSettings } from './prayer/settings-store';
import { useAladhanHijri } from './prayer/timings-store';

export type HijriShift = {
  /** Whole days to read the Umm al-Qura calendar at — anchor plus the visitor's adjustment. */
  shift: number;
  adjustment: number;
  /** Whether AlAdhan's reported date anchored the calendar, or `Intl` alone did. */
  source: 'aladhan' | 'device';
};

/**
 * The one shift the companion's Hijri date **and** the Ramadan countdown read
 * the calendar at, so they cannot disagree.
 *
 * Base: the Umm al-Qura date AlAdhan reported for India's today, when the
 * prayer widget's request has answered — expressed as an offset from `Intl`'s
 * Umm al-Qura (almost always 0). Then the visitor's adjustment (default −1 for
 * India) on top. `null` until the clock is known on the client.
 */
export function useHijriShift(now: number | null): HijriShift | null {
  const [settings] = usePrayerSettings();
  const reported = useAladhanHijri(now === null ? null : indiaDateKey(new Date(now)));
  if (now === null) return null;
  const anchor = anchorOffset(new Date(now), reported);
  return {
    shift: anchor + settings.hijriAdjustment,
    adjustment: settings.hijriAdjustment,
    source: reported ? 'aladhan' : 'device',
  };
}
