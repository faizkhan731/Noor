import { describe, expect, it } from 'vitest';

import { getInitials, stripHonorifics } from '@/lib/format/name';

describe('stripHonorifics', () => {
  it.each([
    ['Hafiz Bilal Ahmed', 'Bilal Ahmed'],
    ['Ustadha Nasreen Fatima', 'Nasreen Fatima'],
    ['Mufti Zaid Rahmani', 'Zaid Rahmani'],
    ['Maulana Abdul Qadir', 'Abdul Qadir'],
    ['Qari Imran Siddiqui', 'Imran Siddiqui'],
    ['Dr Sheikh Yusuf Ali', 'Yusuf Ali'], // stacked honorifics
    ['Shaykh Abdur Rahman', 'Abdur Rahman'],
  ])('%s → %s', (input, expected) => {
    expect(stripHonorifics(input)).toBe(expected);
  });

  it('never strips away the entire name', () => {
    // Someone genuinely known only as "Hafiz" must not become an empty string.
    expect(stripHonorifics('Hafiz')).toBe('Hafiz');
    expect(stripHonorifics('Mufti')).toBe('Mufti');
  });

  it('leaves ordinary names untouched', () => {
    expect(stripHonorifics('Bilal Ahmed')).toBe('Bilal Ahmed');
  });
});

describe('getInitials', () => {
  it('uses the personal name, not the honorific', () => {
    expect(getInitials('Hafiz Bilal Ahmed')).toBe('BA');
    expect(getInitials('Ustadha Nasreen Fatima')).toBe('NF');
    expect(getInitials('Mufti Zaid Rahmani')).toBe('ZR');
  });

  it('distinguishes two scholars sharing an honorific', () => {
    // The whole point: these collided at "HA" before honorifics were stripped.
    expect(getInitials('Hafiz Bilal Ahmed')).not.toBe(getInitials('Hafiz Suhail Akhtar'));
  });

  it('handles single-word and punctuated names', () => {
    expect(getInitials('Abdullah')).toBe('AB');
    expect(getInitials('Abdur-Rahman ibn Yusuf')).toBe('AY');
  });

  it('never returns an empty string', () => {
    expect(getInitials('   ')).toBe('?');
  });
});
