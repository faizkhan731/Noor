/**
 * Calendar days in India Standard Time.
 *
 * The companion's cities are Indian and everything it shows — the Hijri date,
 * prayer times, the āyah of the day — belongs to the **India** calendar day, not
 * to whatever day it is in the server's or the visitor's own zone. Around
 * midnight (or for a visitor abroad) those differ, and two parts of one card
 * disagreeing about which day it is would be a visible bug.
 *
 * India has had no daylight saving since 1945, so IST is a fixed +05:30 and an
 * instant can be built from a wall-clock time without a timezone library.
 */
export const INDIA_TIME_ZONE = 'Asia/Kolkata';

/** IST is UTC+05:30, year-round. */
const IST_OFFSET = '+05:30';

const MS_PER_DAY = 86_400_000;

/** `YYYY-MM-DD`, the calendar date at `instant` in `timeZone`, optionally shifted by whole days. */
export function dateKeyIn(timeZone: string, instant: Date, addDays = 0): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return new Date(Date.UTC(get('year'), get('month') - 1, get('day') + addDays))
    .toISOString()
    .slice(0, 10);
}

/** Today's India date key. */
export function indiaDateKey(instant: Date, addDays = 0): string {
  return dateKeyIn(INDIA_TIME_ZONE, instant, addDays);
}

/** Whole days since 1970-01-01 for a `YYYY-MM-DD` key — a stable integer per calendar day. */
export function dayNumber(dateKey: string): number {
  return Math.floor(Date.parse(`${dateKey}T00:00:00Z`) / MS_PER_DAY);
}

/** `YYYY-MM-DD` → `DD-MM-YYYY`, the form AlAdhan's path segment takes. */
export function toDmy(dateKey: string): string {
  const [y, m, d] = dateKey.split('-');
  return `${d}-${m}-${y}`;
}

/** The instant of an IST wall-clock `HH:MM` on `dateKey`. */
export function istInstant(dateKey: string, hhmm: string): Date {
  return new Date(`${dateKey}T${hhmm}:00${IST_OFFSET}`);
}

/** Shift an instant by whole days. Exact in IST, which has no DST. */
export function addDays(instant: Date, days: number): Date {
  return new Date(instant.getTime() + days * MS_PER_DAY);
}
