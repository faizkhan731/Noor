/**
 * Dates, in one place.
 *
 * `docs/05-architecture.md` §3 has listed `lib/format/date.ts` since M0 and it did
 * not exist, with two visible consequences:
 *
 *   - **Raw ISO strings reached the UI.** `booking-card.tsx` rendered
 *     `from {booking.startsOn}` — literally "from 2026-03-01" — and the enquiry
 *     detail page did the same for `startsOn` and `recursUntil`. A machine format in
 *     a sentence a person reads.
 *   - **Every ad-hoc `toLocaleString('en-GB', …)` in a Server Component formatted in
 *     the *server's* timezone.** Locally that is the developer's zone and it looks
 *     right; deployed it is UTC, so "10:30" on a booking is 16:00 in Lucknow. The
 *     one place that noticed (`/admin/audit`) solved it by labelling the column UTC.
 *
 * So every function here takes an explicit `timeZone` and defaults it, and none of
 * them can be called in a way that silently inherits the host's clock.
 *
 * **A date-only value is formatted in UTC regardless of `timeZone`.** `starts_on` is
 * a Postgres `date`: it has no time and no zone, and `new Date('2026-03-01')` parses
 * as UTC midnight. Rendering that midnight in a zone behind UTC moves it to
 * 28 February — a booking that starts a day earlier than the row says, in one
 * hemisphere only. Detected from the string shape rather than assumed, because the
 * same function is also given real timestamps.
 */

/** `profiles.timezone` and `availability_rules.timezone` both default to this (0002). */
export const DEFAULT_TIME_ZONE = 'Asia/Kolkata';

/** Postgres `date` on the wire: no time, no zone. */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** `time without time zone` on the wire: `HH:MM` or `HH:MM:SS`. */
const TIME_ONLY = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

type DateInput = string | number | Date | null | undefined;

function toDate(value: DateInput): { date: Date; dateOnly: boolean } | null {
  if (value === null || value === undefined || value === '') return null;

  const dateOnly = typeof value === 'string' && DATE_ONLY.test(value);
  const date = value instanceof Date ? value : new Date(value);

  // An unparseable string must not render as "Invalid Date" in a sentence.
  if (Number.isNaN(date.getTime())) return null;

  return { date, dateOnly };
}

function parts(
  value: DateInput,
  options: Intl.DateTimeFormatOptions,
  timeZone: string,
  locale: string,
): string | null {
  const parsed = toDate(value);
  if (!parsed) return null;

  return new Intl.DateTimeFormat(locale, {
    ...options,
    // See the note in the module header: a date carries no zone, so it must not be
    // shifted into one.
    timeZone: parsed.dateOnly ? 'UTC' : timeZone,
  }).format(parsed.date);
}

/**
 * "1 March 2026". The form for a date somebody has to act on — a start date, an
 * expiry, a deadline — where the month written out removes any doubt about
 * day-month order between a reader in Lucknow and one in Chicago.
 */
export function formatDay(
  value: DateInput,
  timeZone: string = DEFAULT_TIME_ZONE,
  locale = 'en-GB',
): string | null {
  return parts(value, { day: 'numeric', month: 'long', year: 'numeric' }, timeZone, locale);
}

/** "1 Mar 2026". For lists and metadata, where the long month costs a line break. */
export function formatDayShort(
  value: DateInput,
  timeZone: string = DEFAULT_TIME_ZONE,
  locale = 'en-GB',
): string | null {
  return parts(value, { day: 'numeric', month: 'short', year: 'numeric' }, timeZone, locale);
}

/** "1 Mar 2026, 14:30". Always 24-hour: an "am/pm" typo on a lesson time is costly. */
export function formatDateTime(
  value: DateInput,
  timeZone: string = DEFAULT_TIME_ZONE,
  locale = 'en-GB',
): string | null {
  return parts(
    value,
    {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    },
    timeZone,
    locale,
  );
}

/**
 * "1 – 20 March 2026", collapsing whatever the two ends share.
 *
 * A range written out twice in full is harder to read than one that states the
 * difference, and this is how a recurring engagement's span is shown.
 */
export function formatDayRange(
  from: DateInput,
  to: DateInput,
  timeZone: string = DEFAULT_TIME_ZONE,
  locale = 'en-GB',
): string | null {
  const start = toDate(from);
  const end = toDate(to);

  if (!start && !end) return null;
  if (!start) return formatDay(to, timeZone, locale);
  if (!end) return formatDay(from, timeZone, locale);

  const zone = start.dateOnly && end.dateOnly ? 'UTC' : timeZone;
  const sameYear =
    new Intl.DateTimeFormat(locale, { year: 'numeric', timeZone }).format(start.date) ===
    new Intl.DateTimeFormat(locale, { year: 'numeric', timeZone }).format(end.date);
  const sameMonth =
    sameYear &&
    new Intl.DateTimeFormat(locale, { month: 'long', timeZone }).format(start.date) ===
      new Intl.DateTimeFormat(locale, { month: 'long', timeZone }).format(end.date);

  const left = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    ...(sameMonth ? {} : { month: 'long' }),
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: zone,
  }).format(start.date);

  const right = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: zone,
  }).format(end.date);

  return `${left} – ${right}`;
}

/**
 * A `time without time zone` such as `18:30:00`, rendered as `18:30`.
 *
 * Deliberately **not** run through `Intl`: the value has no date and no zone, so
 * constructing a `Date` for it would attach today's date and this host's offset, and
 * an 18:30 availability slot would render as 13:00 on a UTC server. The only honest
 * treatment is to print the digits the scholar entered and say which zone they are
 * in — which `timeZoneLabel()` is for.
 */
export function formatTimeOfDay(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = TIME_ONLY.exec(value.trim());
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * "India Standard Time" from `Asia/Kolkata`.
 *
 * The alternative was the string that shipped: `profile-sections.tsx` hardcoded
 * "Times shown in India Standard Time" while `availability_rules` carried a
 * `timezone` column the query never selected — so a teacher in Dubai or Toronto had
 * their hours presented as Indian time, on the page a parent uses to decide when to
 * ask for a lesson.
 *
 * Falls back to the IANA identifier if the runtime has no long name for it, which is
 * still true and still useful; it never falls back to a *different* zone's name.
 *
 * **`longGeneric`, and a fixed reference instant.** Two problems, one answer:
 *
 *   - `timeZoneName: 'long'` is DST-specific, so `America/Toronto` reads "Eastern
 *     Standard Time" in January and "Eastern Daylight Time" in July. The hours this
 *     labels are a *weekly* pattern with no date attached, so naming one half of the
 *     year is simply wrong for the other. `longGeneric` gives "Eastern Time".
 *   - `long` therefore needed the current moment, and `new Date()` in a Server
 *     Component **fails the build** under Cache Components:
 *     `Route "/scholars/[slug]" used \`new Date()\` before accessing either uncached
 *     data or Request data`. It did, on the first build after this module was wired
 *     into the profile page. Reading the clock inside a cached render is exactly the
 *     mistake that error exists to catch — the answer would be frozen at build time.
 *
 * With `longGeneric` the output is DST-independent, verified across January and July
 * for six zones, so the reference instant is arbitrary and this function is pure.
 */
/** Arbitrary and load-bearing only in that it must be a valid date — see above. */
const ZONE_NAME_REFERENCE = new Date(Date.UTC(2024, 0, 15, 12));
export function timeZoneLabel(timeZone: string = DEFAULT_TIME_ZONE, locale = 'en-GB'): string {
  try {
    const found = new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: 'longGeneric' })
      .formatToParts(ZONE_NAME_REFERENCE)
      .find((part) => part.type === 'timeZoneName')?.value;
    return found ?? timeZone;
  } catch {
    // An unknown identifier throws `RangeError` rather than guessing. Showing the raw
    // value is better than showing somebody else's zone.
    return timeZone;
  }
}
