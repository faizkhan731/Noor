import { describe, expect, it } from 'vitest';

import {
  ALADHAN_METHOD_IDS,
  ALADHAN_SCHOOL,
  aladhanDaySchema,
  parseClock,
  parseTimingsResponse,
  timingsKey,
  timingsRequest,
  timingsUrl,
  toInstants,
  type TimingsRequest,
} from '@/features/islamic/prayer/aladhan';
import { CALCULATION_METHODS } from '@/features/islamic/prayer/config';

/** A real response for Lucknow, 18 Oct 2026, Karachi + Hanafi — trimmed to the fields we read. */
const body = () => ({
  code: 200,
  data: {
    timings: {
      Fajr: '04:50',
      Sunrise: '06:07',
      Dhuhr: '11:51',
      Asr: '15:58',
      Sunset: '17:35',
      Maghrib: '17:35',
      Isha: '18:53',
      Imsak: '04:40',
      Midnight: '23:51',
    },
    date: {
      gregorian: { date: '18-10-2026' },
      hijri: { day: '7', month: { number: 5, en: 'Jumādá al-ūlá' }, year: '1448' },
    },
    meta: { timezone: 'Asia/Kolkata', school: 'HANAFI', method: { id: 1 } },
  },
});

const req: TimingsRequest = {
  dateKey: '2026-10-18',
  lat: 26.8467,
  lng: 80.9462,
  methodId: 1,
  school: 1,
};

describe('AlAdhan method mapping', () => {
  it('maps every calculation method the widget offers', () => {
    for (const m of CALCULATION_METHODS) {
      expect(ALADHAN_METHOD_IDS[m.value], m.value).not.toBeUndefined();
    }
  });

  it('uses the ids published by GET /v1/methods', () => {
    // Verified 2026-10-18 against the live endpoint, angle by angle.
    expect(ALADHAN_METHOD_IDS).toEqual({
      Karachi: 1,
      NorthAmerica: 2,
      MuslimWorldLeague: 3,
      UmmAlQura: 4,
      Egyptian: 5,
      Tehran: 7,
      Kuwait: 9,
      Qatar: 10,
      Singapore: 11,
      Turkey: 13,
      MoonsightingCommittee: 15,
      Dubai: 16,
    });
  });

  it('never sends the same id for two methods', () => {
    const ids = Object.values(ALADHAN_METHOD_IDS).filter((v) => v !== null);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('maps school 0 to Shafi‘i and 1 to Hanafi', () => {
    expect(ALADHAN_SCHOOL).toEqual({ shafi: 0, hanafi: 1 });
  });

  it('builds no request for a method without an id — the widget calculates locally', () => {
    const ids = ALADHAN_METHOD_IDS as Record<string, number | null>;
    const saved = ids.Karachi;
    ids.Karachi = null;
    try {
      expect(
        timingsRequest({
          dateKey: '2026-10-18',
          lat: 1,
          lng: 2,
          method: 'Karachi',
          madhab: 'hanafi',
        }),
      ).toBeNull();
    } finally {
      ids.Karachi = saved!;
    }
  });
});

describe('timingsUrl / timingsKey', () => {
  it('asks for the India date, place, method, school, zone and the Umm al-Qura calendar', () => {
    const url = new URL(timingsUrl(req));
    expect(url.origin).toBe('https://api.aladhan.com');
    expect(url.pathname).toBe('/v1/timings/18-10-2026');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      latitude: '26.8467',
      longitude: '80.9462',
      method: '1',
      school: '1',
      timezonestring: 'Asia/Kolkata',
      calendarMethod: 'UAQ',
    });
  });

  it('keys by every input that changes the answer', () => {
    const base = timingsKey(req);
    expect(timingsKey({ ...req, dateKey: '2026-10-19' })).not.toBe(base);
    expect(timingsKey({ ...req, lat: 28.6139 })).not.toBe(base);
    expect(timingsKey({ ...req, methodId: 3 })).not.toBe(base);
    expect(timingsKey({ ...req, school: 0 })).not.toBe(base);
    // …and not by float noise.
    expect(timingsKey({ ...req, lat: 26.84670000001 })).toBe(base);
  });
});

describe('parseClock', () => {
  it.each([
    ['04:50', '04:50'],
    ['04:50 (IST)', '04:50'],
    ['18:53 (+0530)', '18:53'],
    [' 23:59 ', '23:59'],
  ])('accepts %j', (input, out) => expect(parseClock(input)).toBe(out));

  it.each(['4:50', '24:00', '12:60', '12:30pm', '12:30 IST', '', '12:30 (<script>)'])(
    'rejects %j',
    (input) => expect(parseClock(input)).toBeNull(),
  );
});

describe('parseTimingsResponse', () => {
  it('accepts a real response and keeps only the six times and the Hijri date', () => {
    expect(parseTimingsResponse(body(), req)).toEqual({
      dateKey: '2026-10-18',
      times: {
        fajr: '04:50',
        sunrise: '06:07',
        dhuhr: '11:51',
        asr: '15:58',
        maghrib: '17:35',
        isha: '18:53',
      },
      hijri: { day: 7, month: 5, year: 1448 },
    });
  });

  it('strips a zone suffix from each time', () => {
    const b = body();
    b.data.timings.Fajr = '04:50 (IST)';
    expect(parseTimingsResponse(b, req)?.times.fajr).toBe('04:50');
  });

  it('rejects a different day than the one asked for (AlAdhan answers 31-02 with another date)', () => {
    const b = body();
    b.data.date.gregorian.date = '17-02-2026';
    expect(parseTimingsResponse(b, req)).toBeNull();
  });

  it('rejects a different method, school or zone than the one asked for', () => {
    const m = body();
    m.data.meta.method.id = 3;
    expect(parseTimingsResponse(m, req)).toBeNull();
    const s = body();
    s.data.meta.school = 'STANDARD';
    expect(parseTimingsResponse(s, req)).toBeNull();
    expect(parseTimingsResponse(body(), { ...req, school: 0 })).toBeNull();
    const z = body();
    z.data.meta.timezone = 'UTC';
    expect(parseTimingsResponse(z, req)).toBeNull();
  });

  it('rejects times out of order', () => {
    const b = body();
    b.data.timings.Asr = '11:00';
    expect(parseTimingsResponse(b, req)).toBeNull();
  });

  it('rejects malformed bodies', () => {
    for (const bad of [
      null,
      'nope',
      {},
      { code: 400, data: 'Invalid date' },
      { ...body(), code: 500 },
      { code: 200, data: { ...body().data, timings: { ...body().data.timings, Isha: 'late' } } },
      { code: 200, data: { ...body().data, timings: { Fajr: '04:50' } } },
    ]) {
      expect(parseTimingsResponse(bad, req), JSON.stringify(bad)).toBeNull();
    }
  });

  it('keeps the times when only the Hijri block is malformed', () => {
    const b = body() as { data: { date: { hijri: unknown } } };
    b.data.date.hijri = { day: 'seven' };
    const parsed = parseTimingsResponse(b, req);
    expect(parsed?.times.fajr).toBe('04:50');
    expect(parsed?.hijri).toBeNull();
  });

  it('round-trips through the storage schema, which rejects tampered entries', () => {
    const parsed = parseTimingsResponse(body(), req)!;
    expect(aladhanDaySchema.safeParse(JSON.parse(JSON.stringify(parsed))).success).toBe(true);
    expect(
      aladhanDaySchema.safeParse({ ...parsed, times: { ...parsed.times, fajr: '04:50 (IST)' } })
        .success,
    ).toBe(false);
    expect(aladhanDaySchema.safeParse({ ...parsed, dateKey: 'today' }).success).toBe(false);
  });
});

describe('toInstants', () => {
  it('reads the clock as IST wall time on the requested day', () => {
    const t = toInstants(parseTimingsResponse(body(), req)!);
    expect(t.fajr.toISOString()).toBe('2026-10-17T23:20:00.000Z');
    expect(t.isha.toISOString()).toBe('2026-10-18T13:23:00.000Z');
  });
});
