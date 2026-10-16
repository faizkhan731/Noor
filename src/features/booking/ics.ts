/**
 * iCalendar (RFC 5545) generation for a confirmed engagement.
 *
 * Pure string building, no I/O and no `server-only`, so every rule below is
 * unit-testable. The fiddly parts of RFC 5545 are the ones that silently produce
 * a file Google Calendar accepts and Outlook rejects:
 *
 *   - lines are folded at **75 octets**, not 75 characters;
 *   - the separator is CRLF, always, regardless of platform;
 *   - `,` `;` `\` and newlines inside TEXT values must be escaped;
 *   - `UID`, `DTSTAMP` and `VERSION` are mandatory.
 *
 * Times are emitted as UTC instants rather than as local times with a VTIMEZONE
 * block. A VTIMEZONE we generate ourselves would encode our idea of a zone's DST
 * rules and go stale; a UTC instant is unambiguous forever.
 */

export type IcsEvent = {
  uid: string;
  /** Wall-clock start date, `YYYY-MM-DD`. */
  startsOn: string;
  /** Wall-clock end date, `YYYY-MM-DD`. Defaults to `startsOn`. */
  endsOn?: string | null;
  /** Wall-clock start time, `HH:MM[:SS]`. Absent means an all-day event. */
  preferredTime?: string | null;
  /** IANA zone the wall-clock values are expressed in. */
  timeZone: string;
  summary: string;
  description?: string;
  location?: string;
  url?: string;
  /** Maps to the VEVENT STATUS property. */
  status: 'TENTATIVE' | 'CONFIRMED' | 'CANCELLED';
  /** Instant the file was generated. Passed in so output is deterministic. */
  stamp: Date;
  /** Hours to block out when only a start time is known. */
  durationHours?: number;
  /** Weekly recurrence, 0 = Sunday … 6 = Saturday. Empty or absent = one-off. */
  recursWeeklyOn?: number[] | null;
  /** Last date the pattern applies. Absent with a pattern = open-ended. */
  recursUntil?: string | null;
};

/** RFC 5545 day abbreviations, indexed to match Postgres's 0 = Sunday. */
const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

/**
 * Build the RRULE line for a weekly pattern.
 *
 * `UNTIL` is emitted as a UTC timestamp rather than a date. RFC 5545 §3.3.10
 * requires UNTIL's value type to match DTSTART's: a timed DTSTART with a
 * date-only UNTIL is the kind of mismatch that Google Calendar quietly tolerates
 * and Outlook drops the recurrence for. The instant used is the very end of the
 * final day in the event's own timezone, so the last occurrence is included.
 */
export function buildRrule(event: IcsEvent): string | null {
  const days = event.recursWeeklyOn;
  if (!days || days.length === 0) return null;

  const byday = [...new Set(days)]
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    .sort((a, b) => a - b)
    .map((d) => BYDAY[d]);
  if (byday.length === 0) return null;

  const parts = [`FREQ=WEEKLY`, `BYDAY=${byday.join(',')}`];

  if (event.recursUntil) {
    if (event.preferredTime) {
      const endOfDay = zonedWallTimeToUtc(event.recursUntil, '23:59:59', event.timeZone);
      parts.push(`UNTIL=${formatUtcStamp(endOfDay)}`);
    } else {
      // All-day DTSTART is a DATE, so UNTIL must be one too.
      parts.push(`UNTIL=${formatDate(event.recursUntil)}`);
    }
  }

  return `RRULE:${parts.join(';')}`;
}

/** RFC 5545 §3.3.11. Order matters: the backslash rule must run first. */
export function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/**
 * Fold a content line to 75 octets per RFC 5545 §3.1.
 *
 * Counted in UTF-8 bytes, and never split mid-character — an Arabic name in a
 * SUMMARY is three bytes per glyph, so a naive `slice(0, 75)` produces a broken
 * sequence rather than a long line.
 */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;

  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  // Continuation lines carry a leading space, which costs an octet.
  let limit = 75;

  for (const char of line) {
    const size = encoder.encode(char).length;
    if (currentBytes + size > limit) {
      parts.push(current);
      current = '';
      currentBytes = 0;
      limit = 74;
    }
    current += char;
    currentBytes += size;
  }
  if (current) parts.push(current);

  return parts.join('\r\n ');
}

/** `20260726T143000Z` */
export function formatUtcStamp(date: Date): string {
  return `${date.toISOString().replace(/[-:]/g, '').split('.')[0]}Z`;
}

/** `20260726` — the DATE form, used for all-day events. */
export function formatDate(value: string): string {
  return value.replace(/-/g, '');
}

/**
 * Resolve a wall-clock time in an IANA zone to the UTC instant it names.
 *
 * `new Date('2026-07-26T18:00')` is parsed in the *server's* zone, which on
 * Vercel is UTC and in a developer's terminal is not — the same booking would
 * export at different instants depending on where the code ran. This measures
 * the zone's real offset at that moment instead.
 *
 * Iterated twice so a time that falls near a DST transition converges: the first
 * pass picks an offset using the wrong side of the boundary, the second corrects
 * it. India does not observe DST, but `timezone` is a per-booking column.
 */
export function zonedWallTimeToUtc(dateStr: string, timeStr: string, timeZone: string): Date {
  const [h = '00', m = '00', s = '00'] = timeStr.split(':');
  const naive = Date.parse(`${dateStr}T${h.padStart(2, '0')}:${m}:${s}Z`);
  if (Number.isNaN(naive)) throw new Error(`Unparseable wall time: ${dateStr} ${timeStr}`);

  let instant = naive;
  for (let i = 0; i < 2; i++) {
    instant = naive - offsetMsAt(new Date(instant), timeZone);
  }
  return new Date(instant);
}

/** How far ahead of UTC `timeZone` is at this instant, in milliseconds. */
function offsetMsAt(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);

  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  // `hour12: false` yields hour 24 for midnight in some ICU versions.
  const hour = get('hour') % 24;

  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    hour,
    get('minute'),
    get('second'),
  );
  return asUtc - instant.getTime();
}

/** Build a complete VCALENDAR document. */
export function buildIcs(event: IcsEvent): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Noor//Engagements//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.uid}`,
    `DTSTAMP:${formatUtcStamp(event.stamp)}`,
  ];

  if (event.preferredTime) {
    const start = zonedWallTimeToUtc(event.startsOn, event.preferredTime, event.timeZone);
    const end = new Date(start.getTime() + (event.durationHours ?? 1) * 3_600_000);
    lines.push(`DTSTART:${formatUtcStamp(start)}`, `DTEND:${formatUtcStamp(end)}`);
  } else {
    // All-day. DTEND is exclusive in RFC 5545, so a single-day event ends on the
    // following date — otherwise calendars render it a day short.
    //
    // When the event recurs, DTSTART/DTEND describe **one occurrence**, and the
    // span of the whole engagement is carried by RRULE's UNTIL. Using `endsOn`
    // here would make every Tuesday's class last until the course finished.
    const recurs = (event.recursWeeklyOn?.length ?? 0) > 0;
    const endExclusive = new Date(
      `${recurs ? event.startsOn : (event.endsOn ?? event.startsOn)}T00:00:00Z`,
    );
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    lines.push(
      `DTSTART;VALUE=DATE:${formatDate(event.startsOn)}`,
      `DTEND;VALUE=DATE:${formatUtcStamp(endExclusive).slice(0, 8)}`,
    );
  }

  const rrule = buildRrule(event);
  if (rrule) lines.push(rrule);

  lines.push(`SUMMARY:${escapeText(event.summary)}`);
  if (event.description) lines.push(`DESCRIPTION:${escapeText(event.description)}`);
  if (event.location) lines.push(`LOCATION:${escapeText(event.location)}`);
  if (event.url) lines.push(`URL:${escapeText(event.url)}`);
  lines.push(`STATUS:${event.status}`, 'END:VEVENT', 'END:VCALENDAR');

  return lines.map(foldLine).join('\r\n') + '\r\n';
}
