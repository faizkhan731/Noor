import { describe, expect, it } from 'vitest';

import {
  buildIcs,
  buildRrule,
  escapeText,
  foldLine,
  formatUtcStamp,
  zonedWallTimeToUtc,
} from '@/features/booking/ics';

const STAMP = new Date('2026-07-26T09:00:00Z');

describe('escapeText', () => {
  it('escapes the four characters RFC 5545 reserves', () => {
    expect(escapeText('a,b;c\\d')).toBe('a\\,b\\;c\\\\d');
  });

  it('escapes the backslash before anything else', () => {
    // If `;` were escaped first, its new backslash would be escaped again and
    // the value would arrive as `a\\;b`.
    expect(escapeText('a;b')).toBe('a\\;b');
    expect(escapeText('a\\;b')).toBe('a\\\\\\;b');
  });

  it('turns real newlines into the literal two-character sequence', () => {
    expect(escapeText('line one\nline two')).toBe('line one\\nline two');
    expect(escapeText('crlf\r\nhere')).toBe('crlf\\nhere');
  });
});

describe('foldLine', () => {
  it('leaves a short line alone', () => {
    expect(foldLine('SUMMARY:Hifz revision')).toBe('SUMMARY:Hifz revision');
  });

  it('folds at 75 octets with a leading space on continuations', () => {
    const line = 'DESCRIPTION:' + 'x'.repeat(200);
    const folded = foldLine(line);
    const parts = folded.split('\r\n');

    expect(parts.length).toBeGreaterThan(1);
    expect(Buffer.byteLength(parts[0]!, 'utf8')).toBeLessThanOrEqual(75);
    for (const part of parts.slice(1)) {
      expect(part.startsWith(' ')).toBe(true);
      expect(Buffer.byteLength(part, 'utf8')).toBeLessThanOrEqual(75);
    }
    expect(parts.join('').replace(/^ | /g, '')).toContain('x'.repeat(50));
  });

  it('counts octets, not characters, and never splits a multi-byte glyph', () => {
    // Arabic is 2 bytes per glyph in UTF-8; a 60-character line is 120 octets
    // and must fold, even though `line.length` is under the limit.
    const arabic = 'SUMMARY:' + 'ب'.repeat(60);
    const folded = foldLine(arabic);

    expect(folded).toContain('\r\n ');
    for (const part of folded.split('\r\n')) {
      expect(Buffer.byteLength(part, 'utf8')).toBeLessThanOrEqual(75);
    }
    // Unfolding must reproduce the original exactly — no mangled code points.
    expect(folded.split('\r\n ').join('')).toBe(arabic);
  });
});

describe('zonedWallTimeToUtc', () => {
  it('reads a wall time as local to the given zone, not to the server', () => {
    // 18:00 in Kolkata (UTC+5:30) is 12:30 UTC.
    const utc = zonedWallTimeToUtc('2026-07-26', '18:00', 'Asia/Kolkata');
    expect(utc.toISOString()).toBe('2026-07-26T12:30:00.000Z');
  });

  it('handles a zone that observes DST on both sides of the transition', () => {
    // London is UTC+1 in July, UTC+0 in January.
    expect(zonedWallTimeToUtc('2026-07-26', '09:00', 'Europe/London').toISOString()).toBe(
      '2026-07-26T08:00:00.000Z',
    );
    expect(zonedWallTimeToUtc('2026-01-26', '09:00', 'Europe/London').toISOString()).toBe(
      '2026-01-26T09:00:00.000Z',
    );
  });

  it('handles midnight, where a naive hour-24 reading would slip a day', () => {
    expect(zonedWallTimeToUtc('2026-07-26', '00:00', 'Asia/Kolkata').toISOString()).toBe(
      '2026-07-25T18:30:00.000Z',
    );
  });
});

describe('formatUtcStamp', () => {
  it('emits the basic-format UTC timestamp iCalendar expects', () => {
    expect(formatUtcStamp(new Date('2026-07-26T14:30:00Z'))).toBe('20260726T143000Z');
  });
});

describe('buildIcs', () => {
  const base = {
    uid: 'booking-1@noor',
    startsOn: '2026-08-01',
    timeZone: 'Asia/Kolkata',
    summary: 'Hifz revision with Hafiz Bilal Ahmed',
    status: 'CONFIRMED' as const,
    stamp: STAMP,
  };

  it('produces a well-formed document with CRLF separators', () => {
    const ics = buildIcs({ ...base, preferredTime: '17:00' });

    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('VERSION:2.0');
    expect(ics).toContain('UID:booking-1@noor');
    expect(ics).toContain('DTSTAMP:20260726T090000Z');
    expect(ics).toContain('STATUS:CONFIRMED');
    // No bare LF anywhere.
    expect(/[^\r]\n/.test(ics)).toBe(false);
  });

  it('converts the preferred time through the booking timezone', () => {
    const ics = buildIcs({ ...base, preferredTime: '17:00' });
    expect(ics).toContain('DTSTART:20260801T113000Z');
    expect(ics).toContain('DTEND:20260801T123000Z');
  });

  it('honours an explicit duration', () => {
    const ics = buildIcs({ ...base, preferredTime: '17:00', durationHours: 2 });
    expect(ics).toContain('DTEND:20260801T133000Z');
  });

  it('falls back to an all-day event when no time was agreed', () => {
    const ics = buildIcs({ ...base, preferredTime: null });
    expect(ics).toContain('DTSTART;VALUE=DATE:20260801');
    // DTEND is exclusive, so a one-day event ends on the 2nd.
    expect(ics).toContain('DTEND;VALUE=DATE:20260802');
  });

  it('spans a multi-day engagement to the day after it ends', () => {
    const ics = buildIcs({ ...base, preferredTime: null, endsOn: '2026-08-05' });
    expect(ics).toContain('DTSTART;VALUE=DATE:20260801');
    expect(ics).toContain('DTEND;VALUE=DATE:20260806');
  });

  it('escapes a summary containing a comma', () => {
    const ics = buildIcs({
      ...base,
      preferredTime: '17:00',
      summary: 'Tarawih, nightly',
      location: 'Lucknow, Uttar Pradesh',
    });
    expect(ics).toContain('SUMMARY:Tarawih\\, nightly');
    expect(ics).toContain('LOCATION:Lucknow\\, Uttar Pradesh');
  });
});

describe('buildRrule — weekly recurrence', () => {
  const base = {
    uid: 'booking-2@noor',
    startsOn: '2026-08-01',
    timeZone: 'Asia/Kolkata',
    summary: 'Hifz revision',
    status: 'CONFIRMED' as const,
    stamp: STAMP,
  };

  it('is absent for a one-off', () => {
    expect(buildRrule({ ...base, preferredTime: '17:00' })).toBeNull();
    expect(buildRrule({ ...base, preferredTime: '17:00', recursWeeklyOn: [] })).toBeNull();
    expect(buildRrule({ ...base, preferredTime: '17:00', recursWeeklyOn: null })).toBeNull();
  });

  it('maps Postgres weekday numbers to RFC 5545 day names', () => {
    // 0 = Sunday, matching the DB column and availability_rules.
    expect(buildRrule({ ...base, preferredTime: '17:00', recursWeeklyOn: [0, 2, 4] })).toBe(
      'RRULE:FREQ=WEEKLY;BYDAY=SU,TU,TH',
    );
  });

  it('sorts and de-duplicates the day list', () => {
    expect(buildRrule({ ...base, preferredTime: '17:00', recursWeeklyOn: [5, 1, 5, 1] })).toBe(
      'RRULE:FREQ=WEEKLY;BYDAY=MO,FR',
    );
  });

  it('ignores out-of-range days rather than emitting nonsense', () => {
    expect(buildRrule({ ...base, preferredTime: '17:00', recursWeeklyOn: [1, 9, -3] })).toBe(
      'RRULE:FREQ=WEEKLY;BYDAY=MO',
    );
    expect(buildRrule({ ...base, preferredTime: '17:00', recursWeeklyOn: [42] })).toBeNull();
  });

  it('emits UNTIL as a UTC timestamp when DTSTART is timed', () => {
    // RFC 5545 §3.3.10: UNTIL's value type must match DTSTART's. 23:59:59 on the
    // final day in Kolkata is 18:29:59Z, so the last occurrence is included.
    expect(
      buildRrule({
        ...base,
        preferredTime: '17:00',
        recursWeeklyOn: [2],
        recursUntil: '2026-12-31',
      }),
    ).toBe('RRULE:FREQ=WEEKLY;BYDAY=TU;UNTIL=20261231T182959Z');
  });

  it('emits UNTIL as a DATE when DTSTART is all-day', () => {
    expect(
      buildRrule({ ...base, preferredTime: null, recursWeeklyOn: [2], recursUntil: '2026-12-31' }),
    ).toBe('RRULE:FREQ=WEEKLY;BYDAY=TU;UNTIL=20261231');
  });

  it('is open-ended when no until date is given', () => {
    expect(buildRrule({ ...base, preferredTime: '17:00', recursWeeklyOn: [2] })).toBe(
      'RRULE:FREQ=WEEKLY;BYDAY=TU',
    );
  });
});

describe('buildIcs with recurrence', () => {
  const base = {
    uid: 'booking-3@noor',
    startsOn: '2026-08-01',
    timeZone: 'Asia/Kolkata',
    summary: 'Tarawih',
    status: 'CONFIRMED' as const,
    stamp: STAMP,
  };

  it('places the RRULE inside the VEVENT', () => {
    const ics = buildIcs({ ...base, preferredTime: '20:30', recursWeeklyOn: [1, 3] });
    const lines = ics.split('\r\n');
    const rrule = lines.findIndex((l) => l.startsWith('RRULE:'));
    expect(rrule).toBeGreaterThan(lines.indexOf('BEGIN:VEVENT'));
    expect(rrule).toBeLessThan(lines.indexOf('END:VEVENT'));
  });

  it('keeps an all-day occurrence one day long, letting UNTIL carry the span', () => {
    // Without this, every Tuesday class would be marked as lasting until December.
    const ics = buildIcs({
      ...base,
      preferredTime: null,
      endsOn: '2026-12-31',
      recursWeeklyOn: [2],
      recursUntil: '2026-12-31',
    });
    expect(ics).toContain('DTSTART;VALUE=DATE:20260801');
    expect(ics).toContain('DTEND;VALUE=DATE:20260802');
    expect(ics).toContain('UNTIL=20261231');
  });

  it('still spans a multi-day one-off engagement', () => {
    const ics = buildIcs({ ...base, preferredTime: null, endsOn: '2026-08-05' });
    expect(ics).toContain('DTEND;VALUE=DATE:20260806');
  });
});
