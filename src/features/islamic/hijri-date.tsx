import { cacheLife } from 'next/cache';
/**
 * Today's date in the Hijri calendar.
 *
 * Computed with `Intl.DateTimeFormat` on the `islamic-umalqura` calendar — the
 * Umm al-Qura tabulation used across the Gulf. No network call, no library, no
 * API key, and it degrades to the Gregorian date if a runtime lacks the
 * calendar.
 *
 * Cached with `cacheLife('hours')` rather than deferred to request time: under
 * Cache Components a bare `new Date()` is non-deterministic and would opt the
 * whole footer out of the static shell. Everyone seeing the same date until the
 * next revalidation is correct behaviour for a calendar day.
 *
 * Caveat worth stating: Umm al-Qura is a *calculated* calendar. Communities that
 * follow local moon sighting may be a day apart from it, so this is presented as
 * information, never as a ruling on when a month begins.*/
export async function HijriDate({ className }: { className?: string }) {
  'use cache';
  cacheLife('hours');
  let formatted: string;
  try {
    formatted = new Intl.DateTimeFormat('en-GB-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }).format(new Date());
  } catch {
    formatted = new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }).format(new Date());
  }

  return (
    <p
      className={className}
      title="Umm al-Qura calculated calendar — local moon sighting may differ"
    >
      {formatted}
    </p>
  );
}
