import { describe, expect, it } from 'vitest';

import {
  clearAllHref,
  EMPTY_FILTERS,
  MAX_PAGE,
  parseSearchParams,
  splitBudget,
  toQueryString,
} from '@/features/search/search-params';

describe('parseSearchParams — page', () => {
  it.each([
    [undefined, 1],
    ['2', 2],
    ['0', 1],
    ['-3', 1],
    ['abc', 1],
    ['1.5', 1],
  ])('page=%s → %i', (raw, expected) => {
    expect(parseSearchParams({ page: raw }).page).toBe(expected);
  });

  it('clamps a page past the ceiling instead of resetting it to 1', () => {
    // `?page=999` used to read as page 1 and show results, while `?page=3` of a
    // two-page set showed an empty page — two answers to the same question.
    expect(parseSearchParams({ page: '999' }).page).toBe(MAX_PAGE);
    expect(parseSearchParams({ page: String(MAX_PAGE) }).page).toBe(MAX_PAGE);
  });
});

describe('parseSearchParams — budget', () => {
  it('reads the no-JS `budget` field the filter panel submits', () => {
    const f = parseSearchParams({ budget: 'hour:100000' });
    expect(f.ratePeriod).toBe('hour');
    expect(f.maxRate).toBe(100000);
    // And serialises it back to the canonical pair.
    expect(toQueryString(f)).toBe('?max=100000&per=hour');
  });

  it('prefers the canonical `max`/`per` pair when both forms are present', () => {
    const f = parseSearchParams({ budget: 'hour:100000', max: '2000000', per: 'month' });
    expect(f.ratePeriod).toBe('month');
    expect(f.maxRate).toBe(2000000);
  });

  it('ignores a malformed or empty budget', () => {
    for (const budget of ['', 'hour', ':500', 'fortnight:500', 'hour:lots']) {
      const f = parseSearchParams({ budget });
      expect(f.maxRate && f.ratePeriod ? 'applied' : 'ignored').toBe('ignored');
    }
  });

  it('splitBudget splits only well-formed values', () => {
    expect(splitBudget('month:4000000')).toEqual({ period: 'month', amount: '4000000' });
    expect(splitBudget('month:')).toBeNull();
    expect(splitBudget(undefined)).toBeNull();
  });
});

describe('parseSearchParams — titles, services, categories', () => {
  it('reads the legacy hero shape `title=service:<slug>` as a service', () => {
    const f = parseSearchParams({ title: ['hafiz', 'service:tarawih'] });
    expect(f.titles).toEqual(['hafiz']);
    expect(f.services).toEqual(['tarawih']);
  });

  it('keeps `category` values for resolution and round-trips them', () => {
    const f = parseSearchParams({ category: 'hafiz' });
    expect(f.categories).toEqual(['hafiz']);
    expect(toQueryString(f)).toBe('?category=hafiz');
  });

  it('drops an empty category (the hero select’s "Any" option)', () => {
    expect(parseSearchParams({ category: '' }).categories).toEqual([]);
  });

  it('reads `mode=online`, and does not invent it from `online=1`', () => {
    expect(parseSearchParams({ mode: 'online' }).mode).toBe('online');
    expect(parseSearchParams({ online: '1' }).mode).toBeUndefined();
  });
});

describe('clearAllHref', () => {
  it('clears every filter, the free text and the city', () => {
    const f = parseSearchParams({
      q: 'tajwid',
      city: 'Hyderabad',
      state: 'telangana',
      title: 'hafiz',
      maslak: 'deobandi',
      verified: '1',
      page: '3',
    });
    expect(clearAllHref(f)).toBe('/scholars');
  });

  it('keeps the sort order, which is not a filter', () => {
    const f = parseSearchParams({ q: 'x', sort: 'rating' });
    expect(clearAllHref(f)).toBe('/scholars?sort=rating');
  });
});

describe('toQueryString', () => {
  it('is empty for the default filters', () => {
    expect(toQueryString(EMPTY_FILTERS)).toBe('');
  });

  it('round-trips through the parser', () => {
    const qs =
      '?q=quran&city=lucknow&title=hafiz&service=tarawih&lang=ur&verified=1&mode=online&maslak=deobandi&max=50000&per=hour&sort=rating&page=2';
    const parsed = parseSearchParams(Object.fromEntries(new URLSearchParams(qs)));
    expect(toQueryString(parsed)).toBe(qs);
  });
});
