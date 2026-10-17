import * as adhan from 'adhan';
import { describe, expect, it, vi } from 'vitest';

import {
  calendarDateIn,
  localTimes,
  nextPrayer,
  nextToday,
  prayersFor,
} from '@/features/islamic/prayer/next-prayer';

const IST = 'Asia/Kolkata';
const lucknow = new adhan.Coordinates(26.8467, 80.9462);
const params = () => adhan.CalculationMethod.Karachi();

/** An instant given as IST wall-clock time. */
const ist = (iso: string) => new Date(`${iso}+05:30`);

const istDay = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: IST, dateStyle: 'short' }).format(d);

describe('prayersFor', () => {
  it('names the next prayer within the day', () => {
    const { next } = prayersFor(lucknow, params(), ist('2026-03-10T13:30:00'), IST);
    expect(next?.key).toBe('asr');
    expect(next?.tomorrow).toBe(false);
  });

  it('after Isha, the next prayer is tomorrow’s Fajr — not nothing', () => {
    const now = ist('2026-03-10T22:30:00');
    const { next, times } = prayersFor(lucknow, params(), now, IST);
    expect(times.isha.getTime()).toBeLessThan(now.getTime());
    expect(next?.key).toBe('fajr');
    expect(next?.tomorrow).toBe(true);
    expect(next!.time.getTime()).toBeGreaterThan(now.getTime());
    expect(istDay(next!.time)).toBe('2026-03-11');
  });

  it('just after midnight, Fajr is today’s, not a day later', () => {
    const now = ist('2026-03-11T00:20:00');
    const { next } = prayersFor(lucknow, params(), now, IST);
    expect(next?.key).toBe('fajr');
    expect(next?.tomorrow).toBe(false);
    expect(istDay(next!.time)).toBe('2026-03-11');
  });
});

describe('calendarDateIn', () => {
  it('uses the IST date, whatever the runtime zone', () => {
    // 20:00 UTC is 01:30 the next day in India.
    const d = calendarDateIn(IST, new Date('2026-03-10T20:00:00Z'));
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate()]).toEqual([2026, 3, 11]);
  });

  it('rolls over month ends when adding a day', () => {
    const d = calendarDateIn(IST, ist('2026-02-28T12:00:00'), 1);
    expect([d.getMonth() + 1, d.getDate()]).toEqual([3, 1]);
  });
});

describe('nextPrayer — any source of times', () => {
  // AlAdhan's Lucknow day, 18 Oct 2026, as instants.
  const day = {
    fajr: ist('2026-10-18T04:50:00'),
    sunrise: ist('2026-10-18T06:07:00'),
    dhuhr: ist('2026-10-18T11:51:00'),
    asr: ist('2026-10-18T15:58:00'),
    maghrib: ist('2026-10-18T17:35:00'),
    isha: ist('2026-10-18T18:53:00'),
  };

  it('names the next time within the day, sunrise included', () => {
    expect(nextToday(day, ist('2026-10-18T05:00:00'))?.key).toBe('sunrise');
    expect(nextToday(day, ist('2026-10-18T16:00:00'))?.key).toBe('maghrib');
    // Exactly at a time, that time has arrived — the next one is after it.
    expect(nextToday(day, ist('2026-10-18T11:51:00'))?.key).toBe('asr');
  });

  it('after Isha asks for tomorrow’s Fajr, and only then', () => {
    const tomorrow = vi.fn(() => ist('2026-10-19T04:51:00'));
    expect(nextPrayer(day, ist('2026-10-18T12:00:00'), tomorrow)?.key).toBe('asr');
    expect(tomorrow).not.toHaveBeenCalled();

    const next = nextPrayer(day, ist('2026-10-18T21:00:00'), tomorrow);
    expect(next).toEqual({ key: 'fajr', time: ist('2026-10-19T04:51:00'), tomorrow: true });
  });

  it('shows no next prayer rather than a wrong one when tomorrow is unknown', () => {
    expect(nextPrayer(day, ist('2026-10-18T21:00:00'), () => null)).toBeNull();
  });

  it('local calculation agrees with AlAdhan to within two minutes (same convention)', () => {
    // A sanity check on the fallback, not a contract: both implement Karachi/Hanafi.
    const hanafi = adhan.CalculationMethod.Karachi();
    hanafi.madhab = adhan.Madhab.Hanafi;
    const local = localTimes(lucknow, hanafi, ist('2026-10-18T12:00:00'), IST);
    for (const key of Object.keys(day) as (keyof typeof day)[]) {
      expect(Math.abs(local[key].getTime() - day[key].getTime()), key).toBeLessThanOrEqual(120_000);
    }
  });
});
