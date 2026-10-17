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

/** One day's six times, whatever produced them (AlAdhan or `adhan` on the device). */
export type DayTimes = Record<PrayerKey, Date>;

export type NextPrayer = { key: PrayerKey; time: Date; tomorrow: boolean };

export type DayPrayers = {
  times: DayTimes;
  next: NextPrayer | null;
};

const ORDER: PrayerKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

/**
 * The next time today, in order — `null` after Isha. Matches `adhan`'s own
 * `nextPrayer()`, sunrise included: it is the end of Fajr's window, which is
 * what someone looking at the widget before dawn needs to know.
 */
export function nextToday(times: DayTimes, now: Date): NextPrayer | null {
  for (const key of ORDER) {
    if (times[key].getTime() > now.getTime()) return { key, time: times[key], tomorrow: false };
  }
  return null;
}

/**
 * The next prayer — which after Isha is **tomorrow's Fajr**.
 *
 * `adhan`'s `nextPrayer()` only looks within one day, so after Isha it answers
 * `none`, and the widget used to show no "Next" at all for the four or five
 * hours a day when the next prayer is the one people most want to know.
 * `tomorrowFajr` is only consulted in that case.
 */
export function nextPrayer(
  times: DayTimes,
  now: Date,
  tomorrowFajr: () => Date | null,
): NextPrayer | null {
  const today = nextToday(times, now);
  if (today) return today;
  const time = tomorrowFajr();
  return time ? { key: 'fajr', time, tomorrow: true } : null;
}

/** `adhan` for one IST day, as plain `DayTimes`. */
export function localTimes(
  coordinates: adhan.Coordinates,
  params: adhan.CalculationParameters,
  now: Date,
  timeZone: string,
  addDays = 0,
): DayTimes {
  const t = new adhan.PrayerTimes(coordinates, calendarDateIn(timeZone, now, addDays), params);
  return {
    fajr: t.fajr,
    sunrise: t.sunrise,
    dhuhr: t.dhuhr,
    asr: t.asr,
    maghrib: t.maghrib,
    isha: t.isha,
  };
}

/** Today's times and the next prayer, calculated entirely on the device. */
export function prayersFor(
  coordinates: adhan.Coordinates,
  params: adhan.CalculationParameters,
  now: Date,
  timeZone: string,
): DayPrayers {
  const times = localTimes(coordinates, params, now, timeZone);
  const next = nextPrayer(times, now, () => localTimes(coordinates, params, now, timeZone, 1).fajr);
  return { times, next };
}
