import { addDays, INDIA_TIME_ZONE } from './india-date';

/**
 * Hijri date arithmetic, shared by the server-rendered footer date and the
 * client-side companion date and Ramadan countdown, so the three cannot drift.
 *
 * The base is `Intl`'s `islamic-umalqura` calendar — the Umm al-Qura tabulation
 * used across the Gulf. It is *calculated*. In India the month usually begins on
 * local moon sighting, which typically runs a day behind Umm al-Qura, so the
 * site shows Umm al-Qura **shifted by an adjustment** — one day earlier by
 * default, and user-adjustable from −2 to +2 in the prayer widget.
 *
 * Shifting the Hijri date by `n` days is the same as reading the calendar at
 * `n` days from now: "India is a day behind" means India's 6th is Makkah's 6th,
 * a day later. Every function here takes that whole-day shift rather than
 * re-implementing month lengths.
 */

/** The site default — used wherever there is no per-user state (the footer, the first paint). */
export const DEFAULT_HIJRI_ADJUSTMENT = -1;

export const HIJRI_ADJUSTMENTS = [-2, -1, 0, 1, 2] as const;
export type HijriAdjustment = (typeof HIJRI_ADJUSTMENTS)[number];

export function isHijriAdjustment(value: unknown): value is HijriAdjustment {
  return (HIJRI_ADJUSTMENTS as readonly unknown[]).includes(value);
}

export type HijriParts = { day: number; month: number; year: number };

export const RAMADAN = 9;

let numericFormat: Intl.DateTimeFormat | null | undefined;
let longFormat: Intl.DateTimeFormat | null | undefined;

/** `null` when the runtime lacks the calendar; built once, not per call (the countdown loops). */
function numeric(): Intl.DateTimeFormat | null {
  if (numericFormat === undefined) {
    try {
      numericFormat = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
        timeZone: INDIA_TIME_ZONE,
      });
    } catch {
      numericFormat = null;
    }
  }
  return numericFormat;
}

function long(): Intl.DateTimeFormat | null {
  if (longFormat === undefined) {
    try {
      longFormat = new Intl.DateTimeFormat('en-GB-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: INDIA_TIME_ZONE,
      });
    } catch {
      longFormat = null;
    }
  }
  return longFormat;
}

/** The Hijri day, month and year at `instant` (India), shifted by `shiftDays`. */
export function hijriParts(instant: Date, shiftDays = 0): HijriParts | null {
  const format = numeric();
  if (!format) return null;
  try {
    const parts = format.formatToParts(addDays(instant, shiftDays));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const day = get('day');
    const month = get('month');
    const year = get('year');
    return Number.isInteger(day) && Number.isInteger(month) && Number.isInteger(year)
      ? { day, month, year }
      : null;
  } catch {
    return null;
  }
}

/**
 * "6 Jumada I 1448 AH". Degrades to the Gregorian date if the runtime lacks the
 * calendar, rather than rendering nothing.
 */
export function formatHijri(instant: Date, shiftDays = 0): string {
  const shifted = addDays(instant, shiftDays);
  const format = long();
  if (format) {
    try {
      return format.format(shifted);
    } catch {
      // fall through to Gregorian
    }
  }
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: INDIA_TIME_ZONE,
  }).format(instant);
}

export type RamadanStatus = { kind: 'during'; day: number } | { kind: 'until'; days: number };

/**
 * Which day of Ramadan it is, or how many days until it begins — on the same
 * shifted calendar the date beside it is read from, so the two always agree.
 *
 * Steps a day at a time until the month flips. Slower than epoch arithmetic,
 * but it can never disagree with `hijriParts`, and it runs once an hour.
 */
export function ramadanStatus(instant: Date, shiftDays = 0): RamadanStatus | null {
  const today = hijriParts(instant, shiftDays);
  if (!today) return null;
  if (today.month === RAMADAN) return { kind: 'during', day: today.day };

  for (let days = 1; days < 400; days += 1) {
    const parts = hijriParts(instant, shiftDays + days);
    if (parts?.month === RAMADAN && parts.day === 1) return { kind: 'until', days };
  }
  return null;
}

/**
 * How far `reported` (a Hijri date from an external source, for India's today)
 * sits from Umm al-Qura as `Intl` computes it, in whole days within ±2.
 *
 * AlAdhan is asked for the Umm al-Qura calendar too, so this is almost always
 * 0. When it is not, using the offset keeps the date shown and the countdown on
 * the *same* calendar: both are then read from `Intl` at that offset. A report
 * that matches nothing within ±2 is not trusted and contributes 0.
 */
export function anchorOffset(instant: Date, reported: HijriParts | null): number {
  if (!reported) return 0;
  for (const k of [0, -1, 1, -2, 2]) {
    const p = hijriParts(instant, k);
    if (p && p.day === reported.day && p.month === reported.month && p.year === reported.year) {
      return k;
    }
  }
  return 0;
}

/** Plain-language description of an adjustment, for the note under the date. */
export function adjustmentLabel(adjustment: number): string {
  if (adjustment === 0) return 'as calculated';
  const n = Math.abs(adjustment);
  return `${n} ${n === 1 ? 'day' : 'days'} ${adjustment < 0 ? 'earlier' : 'later'}`;
}

/** The honest one-liner shown under (or as the title of) a Hijri date. */
export function hijriNote(adjustment: number): string {
  return adjustment === 0
    ? 'Umm al-Qura, as calculated. Local moon sighting may differ.'
    : `Umm al-Qura, ${adjustmentLabel(adjustment)} for India. Local moon sighting may differ.`;
}
