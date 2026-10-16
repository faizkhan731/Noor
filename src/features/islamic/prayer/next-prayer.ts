import * as adhan from 'adhan';

import type { PrayerKey } from './config';

/**
 * The calendar date at `instant` in `timeZone`, as a local-midnight `Date`.
 *
 * `adhan.PrayerTimes` reads the *local* year/month/day of the date it is given.
 * The widget's times are for an Indian city, shown in India Standard Time, so the
 * day they belong to is the IST day — not whatever day it is in the browser's
 * own zone, which around midnight (or for a visitor abroad) is a different one.
 */
export function calendarDateIn(timeZone: string, instant: Date, addDays = 0): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return new Date(get('year'), get('month') - 1, get('day') + addDays);
}

export type DayPrayers = {
  times: adhan.PrayerTimes;
  next: { key: PrayerKey; time: Date; tomorrow: boolean } | null;
};

/**
 * Today's times, and the next prayer — which after Isha is **tomorrow's Fajr**.
 *
 * `adhan`'s `nextPrayer()` only looks within one day, so after Isha it answers
 * `none`, and the widget used to show no "Next" at all for the four or five
 * hours a day when the next prayer is the one people most want to know.
 */
export function prayersFor(
  coordinates: adhan.Coordinates,
  params: adhan.CalculationParameters,
  now: Date,
  timeZone: string,
): DayPrayers {
  const times = new adhan.PrayerTimes(coordinates, calendarDateIn(timeZone, now), params);
  const next = times.nextPrayer(now);

  if (next !== adhan.Prayer.None) {
    const time = times.timeForPrayer(next);
    if (time) return { times, next: { key: next as PrayerKey, time, tomorrow: false } };
  }

  const tomorrow = new adhan.PrayerTimes(coordinates, calendarDateIn(timeZone, now, 1), params);
  return { times, next: { key: 'fajr', time: tomorrow.fajr, tomorrow: true } };
}
