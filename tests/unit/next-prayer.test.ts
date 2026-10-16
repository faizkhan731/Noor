import * as adhan from 'adhan';
import { describe, expect, it } from 'vitest';

import { calendarDateIn, prayersFor } from '@/features/islamic/prayer/next-prayer';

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
