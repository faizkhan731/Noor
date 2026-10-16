import { describe, expect, it } from 'vitest';

import {
  DEFAULT_TIME_ZONE,
  formatDateTime,
  formatDay,
  formatDayRange,
  formatDayShort,
  formatTimeOfDay,
  timeZoneLabel,
} from '../../src/lib/format/date';

/**
 * The two defects this module exists to stop are both about *silence*: a raw ISO
 * string that looks like a bug only if you read the sentence, and a timezone that is
 * wrong only when the code runs somewhere other than a developer's laptop. Neither
 * would fail a build, so both are asserted here.
 */

describe('formatDay', () => {
  it('turns a Postgres date into something a person reads', () => {
    // The exact string `booking-card.tsx` used to render as "from 2026-03-01".
    expect(formatDay('2026-03-01')).toBe('1 March 2026');
  });

  it('does NOT shift a date-only value into a timezone', () => {
    /*
      The bug this prevents: `new Date('2026-03-01')` is UTC midnight, so formatting
      it in a zone behind UTC lands on 28 February. A `date` column has no time and
      no zone; a booking must not start a day earlier in one hemisphere.
    */
    expect(formatDay('2026-03-01', 'America/Chicago')).toBe('1 March 2026');
    expect(formatDay('2026-03-01', 'Pacific/Kiritimati')).toBe('1 March 2026');
    expect(formatDay('2026-01-01', 'America/Los_Angeles')).toBe('1 January 2026');
  });

  it('does honour the timezone for a real timestamp', () => {
    // 2026-03-01T20:00Z is already 2 March in Kolkata (+05:30). A timestamp carries a
    // moment, so this one legitimately moves.
    expect(formatDay('2026-03-01T20:00:00Z', 'Asia/Kolkata')).toBe('2 March 2026');
    expect(formatDay('2026-03-01T20:00:00Z', 'UTC')).toBe('1 March 2026');
  });

  it('returns null rather than "Invalid Date" for junk', () => {
    for (const bad of [null, undefined, '', 'tomorrow', '2026-13-45T99:99Z']) {
      expect(formatDay(bad)).toBeNull();
    }
  });

  it('defaults to the zone the database defaults to', () => {
    expect(DEFAULT_TIME_ZONE).toBe('Asia/Kolkata');
    expect(formatDay('2026-03-01T20:00:00Z')).toBe(
      formatDay('2026-03-01T20:00:00Z', 'Asia/Kolkata'),
    );
  });
});

describe('formatDayShort and formatDateTime', () => {
  it('shortens the month for lists', () => {
    expect(formatDayShort('2026-03-01')).toBe('1 Mar 2026');
  });

  it('renders a timestamp in the given zone, 24-hour', () => {
    expect(formatDateTime('2026-03-01T09:05:00Z', 'UTC')).toBe('1 Mar 2026, 09:05');
    // +05:30 — the offset that makes an unstated zone obviously wrong.
    expect(formatDateTime('2026-03-01T09:05:00Z', 'Asia/Kolkata')).toBe('1 Mar 2026, 14:35');
  });

  it('never prints am/pm — a mistyped lesson time is expensive', () => {
    expect(formatDateTime('2026-03-01T15:00:00Z', 'UTC')).not.toMatch(/[ap]m/i);
    expect(formatDateTime('2026-03-01T15:00:00Z', 'UTC')).toContain('15:00');
  });
});

describe('formatDayRange', () => {
  it('collapses a shared month and year', () => {
    expect(formatDayRange('2026-03-01', '2026-03-20')).toBe('1 – 20 March 2026');
  });

  it('keeps the month when it differs', () => {
    expect(formatDayRange('2026-03-01', '2026-05-20')).toBe('1 March – 20 May 2026');
  });

  it('keeps the year when it differs', () => {
    expect(formatDayRange('2026-11-01', '2027-02-20')).toBe('1 November 2026 – 20 February 2027');
  });

  it('degrades to one end when the other is missing — an open-ended engagement', () => {
    expect(formatDayRange('2026-03-01', null)).toBe('1 March 2026');
    expect(formatDayRange(null, '2026-03-20')).toBe('20 March 2026');
    expect(formatDayRange(null, null)).toBeNull();
  });
});

describe('formatTimeOfDay', () => {
  it('drops the seconds Postgres sends', () => {
    expect(formatTimeOfDay('18:30:00')).toBe('18:30');
    expect(formatTimeOfDay('09:00')).toBe('09:00');
  });

  it('does not construct a Date, so a UTC server cannot move an availability slot', () => {
    // Asserted as a property rather than by inspection: whatever the host clock is,
    // the digits come back unchanged.
    expect(formatTimeOfDay('18:30:00')).toBe('18:30');
    expect(formatTimeOfDay('00:15:00')).toBe('00:15');
    expect(formatTimeOfDay('23:59:59')).toBe('23:59');
  });

  it('refuses an impossible time instead of rolling it over', () => {
    for (const bad of ['24:00', '12:60', 'noon', '', null, undefined, '1830']) {
      expect(formatTimeOfDay(bad)).toBeNull();
    }
  });
});

describe('timeZoneLabel', () => {
  it('names the zone the scholar actually chose', () => {
    expect(timeZoneLabel('Asia/Kolkata')).toBe('India Standard Time');
    // The two cases the hardcoded "India Standard Time" string got wrong.
    expect(timeZoneLabel('Asia/Dubai')).toMatch(/Gulf/i);
    expect(timeZoneLabel('America/Toronto')).toMatch(/Eastern/i);
  });

  it('is DST-neutral, because the hours it labels have no date', () => {
    /*
      `timeZoneName: 'long'` would say "Eastern Standard Time" in January and "Eastern
      Daylight Time" in July, so half the year would be wrong for a weekly
      availability pattern. `longGeneric` says "Eastern Time" all year. Asserted as
      the absence of the DST words rather than by mocking the clock, because the
      function no longer reads one — `new Date()` in a Server Component fails the
      build under Cache Components.
    */
    for (const zone of ['America/Toronto', 'Europe/London', 'Australia/Sydney']) {
      expect(timeZoneLabel(zone)).not.toMatch(/daylight|summer time/i);
    }
  });

  it('reads no clock, so it is safe inside a cached render', () => {
    // Two calls a moment apart must be identical by construction, not by luck.
    expect(timeZoneLabel('America/Toronto')).toBe(timeZoneLabel('America/Toronto'));
  });

  it('falls back to the identifier, never to another zone', () => {
    expect(timeZoneLabel('Not/AZone')).toBe('Not/AZone');
  });

  it('defaults to the database default', () => {
    expect(timeZoneLabel()).toBe(timeZoneLabel('Asia/Kolkata'));
  });
});
