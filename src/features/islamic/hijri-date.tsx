import { cacheLife } from 'next/cache';

import { DEFAULT_HIJRI_ADJUSTMENT, formatHijri, hijriNote } from './hijri';

/**
 * Today's date in the Hijri calendar, for surfaces with no per-user state (the
 * footer).
 *
 * Umm al-Qura via `Intl`, shifted by the **site default** adjustment
 * (`DEFAULT_HIJRI_ADJUSTMENT`, one day earlier for India) — the same constant
 * the companion's client-side date starts from, so the two agree unless a
 * visitor has chosen a different adjustment in the prayer widget. No network
 * call, no library, no API key; degrades to the Gregorian date if a runtime
 * lacks the calendar.
 *
 * Cached with `cacheLife('hours')` rather than deferred to request time: under
 * Cache Components a bare `new Date()` is non-deterministic and would opt the
 * whole footer out of the static shell. Everyone seeing the same date until the
 * next revalidation is correct behaviour for a calendar day.
 *
 * It is a *calculated* date, presented as information, never as a ruling on
 * when a month begins — the title says so.
 */
export async function HijriDate({ className }: { className?: string }) {
  'use cache';
  cacheLife('hours');
  return (
    <p className={className} title={hijriNote(DEFAULT_HIJRI_ADJUSTMENT)}>
      {formatHijri(new Date(), DEFAULT_HIJRI_ADJUSTMENT)}
    </p>
  );
}
