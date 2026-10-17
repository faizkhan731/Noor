import { z } from 'zod';

import type { HijriParts } from '../hijri';
import { INDIA_TIME_ZONE, istInstant, toDmy } from '../india-date';
import type { MadhabValue, MethodValue, PrayerKey } from './config';

/**
 * AlAdhan (https://aladhan.com/prayer-times-api) — the pure half: method ids,
 * the request URL, and a strict parser for the response.
 *
 * The fetch itself is in the browser (`timings-store.ts`) because the inputs —
 * city, method, madhab — are the visitor's own choices held in localStorage.
 * That needs `https://api.aladhan.com` on `connect-src`; ADR-011 records why.
 *
 * Nothing here trusts the response. AlAdhan answers an impossible date such as
 * `31-02-2026` with *some other day's* timings and HTTP 200, so the parser
 * checks the echoed date, method, school and zone against what was asked for,
 * and that the six times run in order. Anything unexpected returns `null` and
 * the widget falls back to calculating on the device.
 */

export const ALADHAN_ORIGIN = 'https://api.aladhan.com';

/**
 * `adhan` method name → AlAdhan `method` id.
 *
 * Verified against `GET https://api.aladhan.com/v1/methods` (2026-10-18), which
 * returns each id with its angles; every row matches the angles `adhan` uses for
 * the same convention:
 *
 *   Karachi 1 (18/18) · NorthAmerica 2 (15/15) · MuslimWorldLeague 3 (18/17) ·
 *   UmmAlQura 4 (18.5 / 90 min) · Egyptian 5 (19.5/17.5) · Tehran 7 (17.7/14) ·
 *   Kuwait 9 (18/17.5) · Qatar 10 (18 / 90 min) · Singapore 11 (20/18) ·
 *   Turkey 13 (18/17) · MoonsightingCommittee 15 · Dubai 16 (18.2/18.2)
 *
 * `null` means "no AlAdhan equivalent — calculate locally". None is null today;
 * the type keeps a future method from silently sending the wrong id.
 */
export const ALADHAN_METHOD_IDS: Record<MethodValue, number | null> = {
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
};

/** AlAdhan `school`: 0 = Shafi‘i (the "standard" shadow length), 1 = Hanafi. */
export const ALADHAN_SCHOOL: Record<MadhabValue, 0 | 1> = { shafi: 0, hanafi: 1 };

/** What AlAdhan echoes back in `meta.school` for each. */
const SCHOOL_ECHO: Record<0 | 1, string> = { 0: 'STANDARD', 1: 'HANAFI' };

export type TimingsRequest = {
  /** India calendar date, `YYYY-MM-DD`. */
  dateKey: string;
  lat: number;
  lng: number;
  methodId: number;
  school: 0 | 1;
};

/** Build a request, or `null` when the method has no AlAdhan id. */
export function timingsRequest(input: {
  dateKey: string;
  lat: number;
  lng: number;
  method: MethodValue;
  madhab: MadhabValue;
}): TimingsRequest | null {
  const methodId = ALADHAN_METHOD_IDS[input.method];
  if (methodId === null || methodId === undefined) return null;
  return {
    dateKey: input.dateKey,
    lat: input.lat,
    lng: input.lng,
    methodId,
    school: ALADHAN_SCHOOL[input.madhab],
  };
}

/**
 * Four decimal places (~11 m) — far finer than a city-level fix needs, and it
 * keeps the cache key stable against float noise.
 */
const coord = (n: number) => n.toFixed(4);

/** The localStorage / in-memory key. One day, one place, one method, one school. */
export function timingsKey(req: TimingsRequest): string {
  return `${req.dateKey}|${coord(req.lat)},${coord(req.lng)}|m${req.methodId}|s${req.school}`;
}

export function timingsUrl(req: TimingsRequest): string {
  const params = new URLSearchParams({
    latitude: coord(req.lat),
    longitude: coord(req.lng),
    method: String(req.methodId),
    school: String(req.school),
    timezonestring: INDIA_TIME_ZONE,
    // Umm al-Qura — the same calendar `Intl` computes — so the Hijri date in the
    // response can anchor ours. AlAdhan's `adjustment` parameter is ignored for
    // every calendar but MATHEMATICAL (measured), so our own adjustment is
    // applied on our side, once, consistently.
    calendarMethod: 'UAQ',
  });
  return `${ALADHAN_ORIGIN}/v1/timings/${toDmy(req.dateKey)}?${params.toString()}`;
}

/**
 * `"04:50"`, or `"04:50 (IST)"` — AlAdhan appends the zone abbreviation for some
 * formats. Anything else is rejected rather than guessed at.
 */
const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)(?:\s*\([A-Za-z0-9+:\- ]{1,12}\))?$/;

export function parseClock(value: string): string | null {
  const m = CLOCK.exec(value.trim());
  return m ? `${m[1]}:${m[2]}` : null;
}

/** A normalised clock, as stored after parsing. */
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const clock = z
  .string()
  .max(24)
  .refine((v) => parseClock(v) !== null, 'not HH:MM');

const responseSchema = z.object({
  code: z.literal(200),
  data: z.object({
    timings: z.object({
      Fajr: clock,
      Sunrise: clock,
      Dhuhr: clock,
      Asr: clock,
      Maghrib: clock,
      Isha: clock,
    }),
    date: z.object({
      gregorian: z.object({ date: z.string().regex(/^\d{2}-\d{2}-\d{4}$/) }),
    }),
    meta: z.object({
      timezone: z.string(),
      school: z.string(),
      method: z.object({ id: z.number().int() }),
    }),
  }),
});

/** Parsed on its own: a malformed Hijri block costs the anchor, not the prayer times. */
const hijriSchema = z.object({
  day: z.string().regex(/^\d{1,2}$/),
  month: z.object({ number: z.number().int().min(1).max(12) }),
  year: z.string().regex(/^\d{3,4}$/),
});

export type ClockTimes = Record<PrayerKey, string>;

/** The validated, minimal shape — what is cached in localStorage. */
export type AladhanDay = {
  dateKey: string;
  times: ClockTimes;
  hijri: HijriParts | null;
};

export const aladhanDaySchema: z.ZodType<AladhanDay> = z.object({
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  times: z.object({
    fajr: z.string().regex(HHMM),
    sunrise: z.string().regex(HHMM),
    dhuhr: z.string().regex(HHMM),
    asr: z.string().regex(HHMM),
    maghrib: z.string().regex(HHMM),
    isha: z.string().regex(HHMM),
  }),
  hijri: z
    .object({
      day: z.number().int().min(1).max(30),
      month: z.number().int().min(1).max(12),
      year: z.number().int(),
    })
    .nullable(),
});

const ORDER: PrayerKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

/** Strictly increasing through the day. A wrap past midnight is not a day we can display. */
function inOrder(times: ClockTimes): boolean {
  for (let i = 1; i < ORDER.length; i += 1) {
    if (times[ORDER[i]!] <= times[ORDER[i - 1]!]) return false;
  }
  return true;
}

/** Validate an AlAdhan `/timings` body against the request that produced it. */
export function parseTimingsResponse(body: unknown, req: TimingsRequest): AladhanDay | null {
  const parsed = responseSchema.safeParse(body);
  if (!parsed.success) return null;
  const { timings, date, meta } = parsed.data.data;

  if (date.gregorian.date !== toDmy(req.dateKey)) return null;
  if (meta.method.id !== req.methodId) return null;
  if (meta.school.toUpperCase() !== SCHOOL_ECHO[req.school]) return null;
  if (meta.timezone !== INDIA_TIME_ZONE) return null;

  const times: ClockTimes = {
    fajr: parseClock(timings.Fajr)!,
    sunrise: parseClock(timings.Sunrise)!,
    dhuhr: parseClock(timings.Dhuhr)!,
    asr: parseClock(timings.Asr)!,
    maghrib: parseClock(timings.Maghrib)!,
    isha: parseClock(timings.Isha)!,
  };
  if (!inOrder(times)) return null;

  const rawHijri = (body as { data?: { date?: { hijri?: unknown } } }).data?.date?.hijri;
  const h = hijriSchema.safeParse(rawHijri);
  const hijri = h.success
    ? { day: Number(h.data.day), month: h.data.month.number, year: Number(h.data.year) }
    : null;

  return { dateKey: req.dateKey, times, hijri };
}

/** Clock strings → instants, in IST (the zone the request asked for). */
export function toInstants(day: AladhanDay): Record<PrayerKey, Date> {
  return {
    fajr: istInstant(day.dateKey, day.times.fajr),
    sunrise: istInstant(day.dateKey, day.times.sunrise),
    dhuhr: istInstant(day.dateKey, day.times.dhuhr),
    asr: istInstant(day.dateKey, day.times.asr),
    maghrib: istInstant(day.dateKey, day.times.maghrib),
    isha: istInstant(day.dateKey, day.times.isha),
  };
}
