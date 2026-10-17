import { describe, expect, it } from 'vitest';

import {
  anchorOffset,
  DEFAULT_HIJRI_ADJUSTMENT,
  formatHijri,
  hijriNote,
  hijriParts,
  isHijriAdjustment,
  ramadanStatus,
} from '@/features/islamic/hijri';
import { DEFAULT_SETTINGS, parseSettings } from '@/features/islamic/prayer/config';

/** An instant given as IST wall-clock time. */
const ist = (iso: string) => new Date(`${iso}+05:30`);

describe('Hijri adjustment arithmetic', () => {
  const noon = ist('2026-10-18T12:00:00');

  it('reads Umm al-Qura for the India day', () => {
    // Matches AlAdhan's UAQ answer for the same day.
    expect(hijriParts(noon)).toEqual({ day: 7, month: 5, year: 1448 });
    expect(formatHijri(noon)).toBe('7 Jumada I 1448 AH');
  });

  it('defaults to one day earlier for India', () => {
    expect(DEFAULT_HIJRI_ADJUSTMENT).toBe(-1);
    expect(hijriParts(noon, -1)).toEqual({ day: 6, month: 5, year: 1448 });
    expect(formatHijri(noon, -1)).toBe('6 Jumada I 1448 AH');
  });

  it('moves across a month boundary rather than producing day 0', () => {
    // 1 Jumada I 1448 is 12 Oct 2026; one day earlier is the last of Rabi II.
    const first = ist('2026-10-12T12:00:00');
    expect(hijriParts(first)).toMatchObject({ day: 1, month: 5 });
    expect(hijriParts(first, -1)).toMatchObject({ month: 4, year: 1448 });
    expect(hijriParts(first, -1)!.day).toBeGreaterThanOrEqual(29);
  });

  it('uses the India date, not UTC, around midnight', () => {
    // 00:30 IST on the 19th is still the 18th in UTC.
    expect(hijriParts(ist('2026-10-19T00:30:00'))).toEqual({ day: 8, month: 5, year: 1448 });
  });

  it('accepts only −2…+2', () => {
    for (const ok of [-2, -1, 0, 1, 2]) expect(isHijriAdjustment(ok)).toBe(true);
    for (const bad of [-3, 3, 0.5, '1', null, undefined, Number.NaN]) {
      expect(isHijriAdjustment(bad)).toBe(false);
    }
  });

  it('says what it did, honestly', () => {
    expect(hijriNote(-1)).toBe(
      'Umm al-Qura, 1 day earlier for India. Local moon sighting may differ.',
    );
    expect(hijriNote(2)).toContain('2 days later');
    expect(hijriNote(0)).toBe('Umm al-Qura, as calculated. Local moon sighting may differ.');
  });
});

describe('ramadanStatus agrees with the shifted date', () => {
  it('counts one more day under −1, because India’s month starts a day later', () => {
    const now = ist('2026-10-18T12:00:00');
    const base = ramadanStatus(now, 0);
    const india = ramadanStatus(now, -1);
    expect(base?.kind).toBe('until');
    expect(india?.kind).toBe('until');
    if (base?.kind === 'until' && india?.kind === 'until') {
      expect(india.days).toBe(base.days + 1);
      // And the day it lands on reads as 1 Ramadan on the same shifted calendar.
      const start = new Date(now.getTime() + india.days * 86_400_000);
      expect(hijriParts(start, -1)).toMatchObject({ day: 1, month: 9 });
    }
  });

  it('reports the day of Ramadan during the month', () => {
    // Find a day inside Ramadan 1448 by stepping forward on the same calendar.
    const now = ist('2026-10-18T12:00:00');
    const until = ramadanStatus(now, 0);
    if (until?.kind !== 'until') throw new Error('expected a countdown');
    const fifth = new Date(now.getTime() + (until.days + 4) * 86_400_000);
    expect(ramadanStatus(fifth, 0)).toEqual({ kind: 'during', day: 5 });
    // With −1 the same instant is the 4th.
    expect(ramadanStatus(fifth, -1)).toEqual({ kind: 'during', day: 4 });
  });
});

describe('anchorOffset', () => {
  const now = ist('2026-10-18T12:00:00');

  it('is 0 when AlAdhan and Intl agree, and when there is no report', () => {
    expect(anchorOffset(now, { day: 7, month: 5, year: 1448 })).toBe(0);
    expect(anchorOffset(now, null)).toBe(0);
  });

  it('follows AlAdhan when it is a day apart', () => {
    expect(anchorOffset(now, { day: 8, month: 5, year: 1448 })).toBe(1);
    expect(anchorOffset(now, { day: 6, month: 5, year: 1448 })).toBe(-1);
  });

  it('ignores a report that matches nothing nearby', () => {
    expect(anchorOffset(now, { day: 20, month: 1, year: 1300 })).toBe(0);
  });
});

describe('prayer settings', () => {
  it('defaults the Hijri adjustment to the site constant', () => {
    expect(DEFAULT_SETTINGS.hijriAdjustment).toBe(DEFAULT_HIJRI_ADJUSTMENT);
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps settings saved before the adjustment existed, and adds the default', () => {
    expect(
      parseSettings(JSON.stringify({ method: 'MuslimWorldLeague', madhab: 'shafi', cityId: 4 })),
    ).toEqual({
      method: 'MuslimWorldLeague',
      madhab: 'shafi',
      cityId: 4,
      hijriAdjustment: -1,
    });
  });

  it('round-trips a chosen adjustment, and rejects an out-of-range one field by field', () => {
    expect(
      parseSettings(JSON.stringify({ ...DEFAULT_SETTINGS, hijriAdjustment: 0 })).hijriAdjustment,
    ).toBe(0);
    const bad = parseSettings(
      JSON.stringify({ method: 'Bogus', madhab: 'hanafi', hijriAdjustment: 7 }),
    );
    expect(bad).toEqual({ ...DEFAULT_SETTINGS, madhab: 'hanafi' });
  });

  it('survives garbage', () => {
    for (const raw of ['{', 'null', '42', '"x"', '[]'])
      expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS);
  });
});
