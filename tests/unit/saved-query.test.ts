import { describe, expect, it } from 'vitest';

import { resolveSearchFilters } from '@/features/search/resolve';
import {
  alertCopy,
  canonicalQuery,
  savedSearchHref,
  savedSearchLabel,
  toRawParams,
} from '@/features/search/saved-query';
import { parseSearchParams, type RawSearchParams } from '@/features/search/search-params';

/**
 * Saved searches are stored canonically so the `(user_id, query)` unique index
 * (migration 0048) can tell two saves of the same search apart from two
 * different searches. Every case below is a pair that returns the same people
 * and must therefore be the same JSON — or one that must not be.
 */

const catalogue = {
  services: [
    {
      id: 1,
      slug: 'hifz-revision',
      name: 'Hifz revision',
      category: 'quran',
      involvesMinors: false,
    },
    { id: 2, slug: 'tarawih', name: 'Tarawih', category: 'imamat', involvesMinors: false },
  ],
  languages: [{ id: 1, code: 'ur', name: 'Urdu' }],
  states: [{ id: 9, slug: 'uttar-pradesh', name: 'Uttar Pradesh' }],
};

const cities = [
  {
    id: 3,
    name: 'Lucknow',
    slug: 'lucknow',
    stateName: 'Uttar Pradesh',
    stateSlug: 'uttar-pradesh',
    scholarCount: 4,
  },
];

const resolve = (params: RawSearchParams) =>
  resolveSearchFilters(parseSearchParams(params), catalogue, cities);
const canon = (params: RawSearchParams) => canonicalQuery(resolve(params));

describe('canonicalQuery', () => {
  it('has nothing to save for an unfiltered search', () => {
    expect(canon({})).toBeNull();
    // Sort and page narrow nobody, so on their own they are still "everyone".
    expect(canon({ sort: 'rating', page: '3' })).toBeNull();
  });

  it('drops page and sort', () => {
    expect(canon({ title: 'hafiz', sort: 'rating', page: '2' })).toEqual({ title: ['hafiz'] });
  });

  it('treats the order of repeated values as irrelevant', () => {
    expect(canon({ title: ['qari', 'hafiz'] })).toEqual(canon({ title: 'hafiz,qari' }));
  });

  it('folds a category into the title it names', () => {
    expect(canon({ category: 'hafiz' })).toEqual(canon({ title: 'hafiz' }));
  });

  it('stores the matched city by slug, whatever the visitor typed', () => {
    expect(canon({ city: 'Lucknow' })).toEqual({ city: 'lucknow' });
    expect(canon({ city: 'lucknow' })).toEqual({ city: 'lucknow' });
  });

  it('keeps an unmatched place as typed — it may match once that city exists', () => {
    expect(canon({ city: 'Atlantis' })).toEqual({ city: 'Atlantis' });
  });

  it('keeps distinct searches distinct', () => {
    expect(canon({ title: 'hafiz' })).not.toEqual(canon({ title: 'hafiz', verified: '1' }));
  });

  it('round-trips through the parser to the same search', () => {
    const query = canon({
      title: 'hafiz',
      city: 'Lucknow',
      service: 'hifz-revision',
      mode: 'online',
    })!;
    expect(
      canonicalQuery(
        resolveSearchFilters(parseSearchParams(toRawParams(query)), catalogue, cities),
      ),
    ).toEqual(query);
  });
});

describe('savedSearchHref', () => {
  it('opens the live search page, repeated values included', () => {
    expect(savedSearchHref({ title: ['hafiz', 'qari'], city: 'lucknow' })).toBe(
      '/scholars?title=hafiz&title=qari&city=lucknow',
    );
  });
});

describe('savedSearchLabel', () => {
  it('names the search the way its chips read', () => {
    expect(
      savedSearchLabel(
        resolve({ title: 'hafiz', service: 'hifz-revision', city: 'Lucknow', mode: 'online' }),
        catalogue,
      ),
    ).toBe('Hafiz · Hifz revision in Lucknow · Online');
  });

  it('falls back to "Scholars" when only a place is chosen', () => {
    expect(savedSearchLabel(resolve({ city: 'Lucknow' }), catalogue)).toBe('Scholars in Lucknow');
  });

  it('stays inside the database limit of 120 characters', () => {
    const label = savedSearchLabel(resolve({ q: 'x'.repeat(119), title: 'hafiz' }), catalogue);
    expect(label.length).toBeLessThanOrEqual(120);
  });
});

describe('alertCopy', () => {
  it('reads naturally for one, a few and many', () => {
    expect(alertCopy('Hafiz in Lucknow', ['A'])).toEqual({
      title: 'A new scholar matches your search',
      body: 'A new scholar matches “Hafiz in Lucknow”: A.',
    });
    expect(alertCopy('X', ['A', 'B', 'C']).body).toBe('3 new scholars match “X”: A, B and C.');
    expect(alertCopy('X', ['A', 'B', 'C', 'D', 'E']).body).toBe(
      '5 new scholars match “X”: A, B, C and 2 more.',
    );
  });
});
