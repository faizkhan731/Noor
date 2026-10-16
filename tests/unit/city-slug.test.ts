import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  CITY_SLUG_PATTERN,
  RESERVED_PATH_SLUGS,
  citySchema,
} from '../../src/features/search/schemas';

/**
 * The city slug rules are written twice, and this is what keeps the copies honest.
 *
 * Migration 0038 holds them as a CHECK constraint plus
 * `public.is_reserved_path_slug()`, because the database is the boundary and
 * `/admin/cities` is not the only thing that can write to `cities`. `schemas.ts`
 * repeats them so a bad slug produces "that name is reserved" on the field instead
 * of an opaque `23514` from PostgREST.
 *
 * A duplicated rule that nobody compares is a rule that will drift, and the failure
 * mode is quiet in the worst direction: the form accepts a slug the database then
 * refuses, so the administrator sees an internal error on a valid-looking name. So
 * this reads the real migration file — the same stance as the contrast gate reading
 * the real token file — rather than trusting the two to stay in step.
 */

const MIGRATION = readFileSync(
  join(process.cwd(), 'supabase/migrations/0038_city_administration.sql'),
  'utf8',
);

/** The array literal inside `is_reserved_path_slug`, as the migration declares it. */
function migrationReservedSlugs(): string[] {
  const start = MIGRATION.indexOf('create or replace function public.is_reserved_path_slug');
  expect(start, 'is_reserved_path_slug still exists in 0038').toBeGreaterThan(-1);
  const body = MIGRATION.slice(start, MIGRATION.indexOf('$$;', start));
  const array = body.slice(body.indexOf('array['), body.indexOf(']', body.indexOf('array[')));
  return [...array.matchAll(/'([^']+)'/g)].map((m) => m[1]!);
}

describe('the reserved-slug list is the same in SQL and in TypeScript', () => {
  it('the migration still declares one', () => {
    expect(migrationReservedSlugs().length).toBeGreaterThan(10);
  });

  it('every slug the database reserves is also reserved by the form', () => {
    const inSql = migrationReservedSlugs();
    const missing = inSql.filter((slug) => !RESERVED_PATH_SLUGS.includes(slug as never));
    expect(
      missing,
      'these are refused by the CHECK constraint but accepted by the form, so an ' +
        'administrator would meet a raw constraint violation: ' +
        missing.join(', '),
    ).toEqual([]);
  });

  it('and the form reserves nothing the database would allow', () => {
    const inSql = new Set(migrationReservedSlugs());
    const extra = RESERVED_PATH_SLUGS.filter((slug) => !inSql.has(slug));
    expect(
      extra,
      'these are refused by the form but the database would accept them, so the ' +
        'guarantee rests on the UI: ' +
        extra.join(', '),
    ).toEqual([]);
  });

  it('the slug pattern is the one the CHECK constraint applies', () => {
    expect(MIGRATION).toContain("slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'");
    expect(CITY_SLUG_PATTERN.source).toBe('^[a-z0-9]+(-[a-z0-9]+)*$');
  });

  it('the length bounds agree with the constraint', () => {
    expect(MIGRATION).toContain('length(slug) between 2 and 64');
    expect(MIGRATION).toContain('length(btrim(name)) between 2 and 80');
  });
});

describe('citySchema rejects what would break a URL', () => {
  const valid = {
    stateId: 1,
    name: 'Bareilly',
    slug: 'bareilly',
    population: 903668,
    lat: 28.367,
    lng: 79.4304,
    isActive: true,
  };

  it('accepts a well-formed city', () => {
    expect(citySchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ['a space', 'New Delhi'],
    ['an uppercase letter that survives normalisation', 'BAREILLY!'],
    ['a dot', 'sitemap.xml'],
    ['a slash', 'india/delhi'],
    ['a leading hyphen', '-delhi'],
    ['a double hyphen', 'new--delhi'],
    ['an underscore', 'new_delhi'],
    ['path traversal', '..'],
    ['a percent escape', '%2e%2e'],
    ['a single character', 'a'],
  ])('rejects %s', (_why, slug) => {
    expect(citySchema.safeParse({ ...valid, slug }).success).toBe(false);
  });

  it('lower-cases a slug rather than rejecting it', () => {
    const parsed = citySchema.safeParse({ ...valid, slug: 'BAREILLY' });
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.slug).toBe('bareilly');
  });

  it('rejects a reserved slug', () => {
    for (const slug of ['scholars', 'admin', 'sitemap.xml']) {
      expect(citySchema.safeParse({ ...valid, slug }).success).toBe(false);
    }
  });

  it('rejects one coordinate without the other', () => {
    expect(citySchema.safeParse({ ...valid, lng: null }).success).toBe(false);
    expect(citySchema.safeParse({ ...valid, lat: null }).success).toBe(false);
  });

  it('accepts no coordinates at all — a city may have no recorded position', () => {
    expect(citySchema.safeParse({ ...valid, lat: null, lng: null }).success).toBe(true);
  });

  it('rejects coordinates outside the world', () => {
    expect(citySchema.safeParse({ ...valid, lat: 91 }).success).toBe(false);
    expect(citySchema.safeParse({ ...valid, lng: -181 }).success).toBe(false);
  });
});
