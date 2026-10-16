import { describe, expect, it } from 'vitest';

import {
  editDistance,
  normalizePlace,
  resolvePlaceText,
  resolveSearchFilters,
  type PlaceCity,
  type ResolveCatalogue,
} from '@/features/search/resolve';
import { parseSearchParams } from '@/features/search/search-params';

const city = (
  id: number,
  name: string,
  stateSlug: string,
  stateName: string,
  scholarCount = 0,
  slug = name.toLowerCase().replace(/\s+/g, '-'),
): PlaceCity => ({ id, name, slug, stateName, stateSlug, scholarCount });

const STATES = [
  { id: 1, slug: 'telangana', name: 'Telangana' },
  { id: 2, slug: 'uttar-pradesh', name: 'Uttar Pradesh' },
  { id: 3, slug: 'maharashtra', name: 'Maharashtra' },
  { id: 4, slug: 'delhi', name: 'Delhi' },
  { id: 5, slug: 'bihar', name: 'Bihar' },
  { id: 6, slug: 'jammu-and-kashmir', name: 'Jammu and Kashmir' },
];

const CITIES = [
  city(10, 'Hyderabad', 'telangana', 'Telangana', 1),
  city(11, 'Lucknow', 'uttar-pradesh', 'Uttar Pradesh', 2),
  city(12, 'Mumbai', 'maharashtra', 'Maharashtra', 1),
  city(13, 'Delhi', 'delhi', 'Delhi', 1),
  // The same name in two states — the trailing state must disambiguate.
  city(14, 'Aurangabad', 'maharashtra', 'Maharashtra', 3),
  city(15, 'Aurangabad', 'bihar', 'Bihar', 0, 'aurangabad-bihar'),
];

const CATALOGUE: ResolveCatalogue = {
  services: [
    { id: 1, slug: 'tarawih', name: 'Tarawih' },
    { id: 2, slug: 'arabic-teaching', name: 'Arabic teaching' },
  ],
  languages: [
    { id: 1, code: 'ur', name: 'Urdu' },
    { id: 2, code: 'en', name: 'English' },
  ],
  states: STATES,
};

describe('normalizePlace', () => {
  it('folds case, accents, hyphens and spacing', () => {
    expect(normalizePlace('  Uttar-Pradesh ')).toBe('uttar pradesh');
    expect(normalizePlace('Bengalūru')).toBe('bengaluru');
    expect(normalizePlace('NEW   DELHI')).toBe('new delhi');
  });
});

describe('resolvePlaceText — cities', () => {
  it.each([
    ['Hyderabad', 10],
    ['hyderabad', 10],
    ['HYDERABAD', 10],
    ['  Lucknow ', 11],
    ['lucknow, Uttar Pradesh', 11],
    ['Mumbai, India', 12],
    ['Bombay', 12],
    ['new delhi', 13],
    ['delhi', 13], // a city and a state share the name: the city wins
  ])('%s → city %i', (text, id) => {
    expect(resolvePlaceText(text, CITIES, STATES).city?.id).toBe(id);
  });

  it('uses a trailing state to pick between same-named cities', () => {
    expect(resolvePlaceText('Aurangabad, Bihar', CITIES, STATES).city?.id).toBe(15);
    expect(resolvePlaceText('Aurangabad, Maharashtra', CITIES, STATES).city?.id).toBe(14);
  });

  it('prefers the city with more scholars when a name is ambiguous', () => {
    expect(resolvePlaceText('Aurangabad', CITIES, STATES).city?.id).toBe(14);
  });
});

describe('resolvePlaceText — states', () => {
  it.each([
    ['Telangana', 'telangana'],
    ['uttar pradesh', 'uttar-pradesh'],
    ['uttar-pradesh', 'uttar-pradesh'],
    ['Jammu and Kashmir', 'jammu-and-kashmir'],
  ])('%s → state %s', (text, slug) => {
    const r = resolvePlaceText(text, CITIES, STATES);
    expect(r.city).toBeNull();
    expect(r.state?.slug).toBe(slug);
    expect(r.unmatchedText).toBeNull();
  });

  it('applies a real state after an unknown town, and still reports the town', () => {
    const r = resolvePlaceText('Nowhereville, Telangana', CITIES, STATES);
    expect(r.state?.slug).toBe('telangana');
    expect(r.unmatchedText).toBe('Nowhereville');
  });
});

describe('resolvePlaceText — unmatched', () => {
  it('reports a typo with a did-you-mean', () => {
    const r = resolvePlaceText('Hydrabad', CITIES, STATES);
    expect(r.city).toBeNull();
    expect(r.state).toBeNull();
    expect(r.unmatchedText).toBe('Hydrabad');
    expect(r.suggestion).toEqual({ label: 'Hyderabad', patch: { city: 'hyderabad' } });
  });

  it('suggests the only name a prefix fits', () => {
    expect(resolvePlaceText('Luck', CITIES, STATES).suggestion?.label).toBe('Lucknow');
  });

  it('offers nothing when nothing is close', () => {
    const r = resolvePlaceText('Zzyzx', CITIES, STATES);
    expect(r.unmatchedText).toBe('Zzyzx');
    expect(r.suggestion).toBeNull();
  });
});

describe('resolveSearchFilters', () => {
  const resolve = (params: Record<string, string | string[]>) =>
    resolveSearchFilters(parseSearchParams(params), CATALOGUE, CITIES);

  it('resolves the hero’s free-text city and keeps the typed text in the URL state', () => {
    const r = resolve({ city: 'Hyderabad' });
    expect(r.city?.id).toBe(10);
    expect(r.filters.city).toBe('Hyderabad');
    expect(r.unmatched).toEqual([]);
  });

  it('treats a state typed into the city field as a state filter', () => {
    const r = resolve({ city: 'Uttar Pradesh' });
    expect(r.city).toBeNull();
    expect(r.state?.slug).toBe('uttar-pradesh');
    expect(r.stateFromCityText).toBe(true);
  });

  it('resolves `?state=` by slug or by name', () => {
    expect(resolve({ state: 'telangana' }).state?.id).toBe(1);
    expect(resolve({ state: 'Telangana' }).state?.id).toBe(1);
    expect(resolve({ state: 'telangana' }).stateFromCityText).toBe(false);
  });

  it('never drops an unknown city silently', () => {
    const r = resolve({ city: 'Hydrabad' });
    expect(r.city).toBeNull();
    expect(r.unmatched).toHaveLength(1);
    expect(r.unmatched[0]).toMatchObject({ key: 'city', text: 'Hydrabad' });
  });

  it('reports an unknown state', () => {
    const r = resolve({ state: 'atlantis' });
    expect(r.state).toBeNull();
    expect(r.unmatched[0]).toMatchObject({ key: 'state', text: 'atlantis' });
  });

  it('folds `category` into titles or services', () => {
    expect(resolve({ category: 'hafiz' }).filters).toMatchObject({
      titles: ['hafiz'],
      services: [],
      categories: [],
    });
    expect(resolve({ category: 'tarawih' }).filters).toMatchObject({
      titles: [],
      services: ['tarawih'],
      categories: [],
    });
  });

  it('does not duplicate a category already present as a title', () => {
    expect(resolve({ category: 'hafiz', title: 'hafiz' }).filters.titles).toEqual(['hafiz']);
  });

  it('removes unknown services and categories from the applied filters, and says so', () => {
    const r = resolve({ service: ['arabic', 'tarawih'], category: 'wizard' });
    expect(r.filters.services).toEqual(['tarawih']);
    expect(r.unmatched.map((u) => [u.key, u.text])).toEqual([
      ['service', 'arabic'],
      ['category', 'wizard'],
    ]);
  });

  it('drops language codes the catalogue does not hold', () => {
    expect(resolve({ lang: ['ur', 'xx'] }).filters.languages).toEqual(['ur']);
  });

  it('does not touch maslak or madhhab — they are filters, passed through as given', () => {
    const r = resolve({ maslak: 'deobandi', madhhab: 'hanafi' });
    expect(r.filters.maslak).toBe('deobandi');
    expect(r.filters.madhhab).toBe('hanafi');
  });
});

describe('editDistance', () => {
  it('measures single edits and bails out above the budget', () => {
    expect(editDistance('hydrabad', 'hyderabad')).toBe(1);
    expect(editDistance('lucknow', 'lucknow')).toBe(0);
    expect(editDistance('a', 'abcdefgh', 2)).toBe(3);
  });
});

describe('resolveSearchFilters — when the place lists failed to load', () => {
  it('does not claim a real city is unknown', () => {
    const r = resolveSearchFilters(
      parseSearchParams({ city: 'Lucknow', state: 'bihar' }),
      { ...CATALOGUE, states: [] },
      [],
    );
    expect(r.unmatched).toEqual([]);
    expect(r.city).toBeNull();
    expect(r.state).toBeNull();
  });
});
