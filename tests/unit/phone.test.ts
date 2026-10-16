import { describe, expect, it } from 'vitest';

import { formatPhone, phoneHref } from '@/lib/format/phone';

describe('formatPhone', () => {
  it('groups an Indian mobile however it was stored', () => {
    // The bare digits sync_phone_verified writes, and the seeded spaced form.
    expect(formatPhone('919820011223')).toBe('+91 98200 11223');
    expect(formatPhone('+91 98200 11223')).toBe('+91 98200 11223');
    expect(formatPhone('+91-98200-11223')).toBe('+91 98200 11223');
  });

  it('shows any other number as +digits rather than guessing a grouping', () => {
    expect(formatPhone('447700900123')).toBe('+447700900123');
    expect(formatPhone('+1 (415) 555-0100')).toBe('+14155550100');
  });

  it('returns null for nothing to show', () => {
    expect(formatPhone(null)).toBeNull();
    expect(formatPhone('')).toBeNull();
    expect(formatPhone('n/a')).toBeNull();
  });
});

describe('phoneHref', () => {
  it('is always the full international form, unspaced', () => {
    expect(phoneHref('919820011223')).toBe('tel:+919820011223');
    expect(phoneHref('+91 98200 11223')).toBe('tel:+919820011223');
  });

  it('returns null when there are no digits', () => {
    expect(phoneHref(undefined)).toBeNull();
    expect(phoneHref('—')).toBeNull();
  });
});
