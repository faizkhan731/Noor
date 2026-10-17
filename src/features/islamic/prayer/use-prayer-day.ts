'use client';

import * as adhan from 'adhan';
import { useMemo } from 'react';

import { INDIA_TIME_ZONE, indiaDateKey } from '../india-date';
import { timingsRequest, toInstants } from './aladhan';
import type { PrayerSettings } from './config';
import { localTimes, nextPrayer, nextToday, type DayTimes, type NextPrayer } from './next-prayer';
import { useAladhanDay } from './timings-store';

export type PrayerSource = 'aladhan' | 'device';

export type PrayerDay =
  | { status: 'loading' }
  | {
      status: 'ready';
      source: PrayerSource;
      times: DayTimes;
      /** `undefined` while tomorrow's Fajr is still being fetched (after Isha only). */
      next: NextPrayer | null | undefined;
      /** Where tomorrow's Fajr came from, when it is the next prayer. */
      nextSource: PrayerSource;
    };

type Place = { lat: number; lng: number };

/**
 * Today's prayer times for a place and a set of settings — from AlAdhan when it
 * answers, calculated on the device with `adhan` when it does not.
 *
 * The fallback is total: a timeout, an HTTP error, a malformed or mismatched
 * body, a blocked request, or a method AlAdhan does not offer all end in the
 * same complete widget, with a source note saying which it is. Times from the
 * two sources are never mixed silently — after Isha, tomorrow's Fajr is fetched
 * too, and if *that* fails the next-prayer panel says it was calculated here.
 */
export function usePrayerDay(
  place: Place | undefined,
  settings: Pick<PrayerSettings, 'method' | 'madhab'>,
  now: number | null,
): PrayerDay | null {
  const todayKey = now === null ? null : indiaDateKey(new Date(now));

  const { method, madhab } = settings;
  const todayReq = useMemo(
    () =>
      todayKey && place
        ? timingsRequest({ dateKey: todayKey, lat: place.lat, lng: place.lng, method, madhab })
        : null,
    [todayKey, place, method, madhab],
  );
  const today = useAladhanDay(todayReq);

  // `adhan` parameters for the device fallback. Cheap, and needed for tomorrow's
  // Fajr even when today came from AlAdhan.
  const local = useMemo(() => {
    if (!place) return null;
    const params = adhan.CalculationMethod[method]();
    params.madhab = madhab === 'hanafi' ? adhan.Madhab.Hanafi : adhan.Madhab.Shafi;
    return { coords: new adhan.Coordinates(place.lat, place.lng), params };
  }, [place, method, madhab]);

  const apiTimes = useMemo(() => (today?.status === 'ok' ? toInstants(today.day) : null), [today]);

  // After Isha by AlAdhan's own times, the next prayer is tomorrow's Fajr: ask
  // for tomorrow too, on the same terms.
  const afterIsha =
    apiTimes !== null && now !== null && nextToday(apiTimes, new Date(now)) === null;
  const tomorrowReq = useMemo(
    () =>
      afterIsha && todayReq && now !== null
        ? { ...todayReq, dateKey: indiaDateKey(new Date(now), 1) }
        : null,
    // `now` changes every tick; tomorrow's key only changes with the day.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [afterIsha, todayReq],
  );
  const tomorrow = useAladhanDay(tomorrowReq);

  if (now === null || !place || !local) return null;
  const instant = new Date(now);
  const localTomorrowFajr = () =>
    localTimes(local.coords, local.params, instant, INDIA_TIME_ZONE, 1).fajr;

  // A request exists but has not answered: hold the sized skeleton rather than
  // painting device times that may be replaced a moment later.
  if (todayReq && (today === null || today.status === 'loading')) return { status: 'loading' };

  if (apiTimes) {
    if (!afterIsha) {
      return {
        status: 'ready',
        source: 'aladhan',
        times: apiTimes,
        next: nextToday(apiTimes, instant),
        nextSource: 'aladhan',
      };
    }
    if (tomorrow?.status === 'ok') {
      return {
        status: 'ready',
        source: 'aladhan',
        times: apiTimes,
        next: { key: 'fajr', time: toInstants(tomorrow.day).fajr, tomorrow: true },
        nextSource: 'aladhan',
      };
    }
    if (tomorrow?.status === 'error') {
      return {
        status: 'ready',
        source: 'aladhan',
        times: apiTimes,
        next: { key: 'fajr', time: localTomorrowFajr(), tomorrow: true },
        nextSource: 'device',
      };
    }
    return {
      status: 'ready',
      source: 'aladhan',
      times: apiTimes,
      next: undefined,
      nextSource: 'aladhan',
    };
  }

  // No request (method without an AlAdhan id), or it failed: calculate here.
  const times = localTimes(local.coords, local.params, instant, INDIA_TIME_ZONE);
  return {
    status: 'ready',
    source: 'device',
    times,
    next: nextPrayer(times, instant, localTomorrowFajr),
    nextSource: 'device',
  };
}
