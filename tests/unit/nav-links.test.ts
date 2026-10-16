import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { footerNav, isHashHref, popularSearches, primaryNav } from '@/config/nav';
import { SCHOLAR_TITLES } from '@/config/site';
import { HERO_SERVICE_OPTIONS } from '@/features/marketing/hero-options';
import { KEYS, parseSearchParams, toQueryString } from '@/features/search/search-params';

/**
 * Every service slug the database is seeded with, read from the SQL itself, so
 * a link that names a service nobody can list fails here rather than returning
 * every scholar under a label that promises a filter.
 */
function seededServiceSlugs(): Set<string> {
  const root = join(__dirname, '..', '..', 'supabase');
  const files = [
    join(root, 'seed.sql'),
    ...readdirSync(join(root, 'migrations')).map((f) => join(root, 'migrations', f)),
  ];
  const slugs = new Set<string>();
  for (const file of files) {
    const sql = readFileSync(file, 'utf8');
    for (const block of sql.matchAll(/insert into public\.services[^;]*?values([\s\S]*?);/gi)) {
      for (const row of block[1]!.matchAll(/\(\s*'([a-z0-9-]+)'/g)) slugs.add(row[1]!);
    }
  }
  return slugs;
}

const SERVICES = seededServiceSlugs();
const TITLES = new Set<string>(SCHOLAR_TITLES.map((t) => t.value));
const KNOWN_KEYS = new Set<string>(Object.values(KEYS));

const allLinks = [...primaryNav, ...footerNav.flatMap((g) => g.items), ...popularSearches].map(
  (i) => [i.label, i.href] as const,
);

const searchLinks = allLinks.filter(([, href]) => href.startsWith('/scholars?'));

describe('seed parsing', () => {
  it('found the catalogue', () => {
    expect(SERVICES.has('tarawih')).toBe(true);
    expect(SERVICES.has('arabic-teaching')).toBe(true);
    expect(SERVICES.has('noorani-qaida')).toBe(true);
  });
});

describe('nav and footer search links', () => {
  it.each(searchLinks)('%s (%s) uses only keys the parser reads', (_, href) => {
    const sp = new URLSearchParams(href.split('?')[1]);
    for (const key of sp.keys()) expect(KNOWN_KEYS, `unknown key "${key}"`).toContain(key);
  });

  it.each(searchLinks)('%s (%s) survives parsing intact', (_, href) => {
    // If any value were dropped as malformed, the canonical form would differ.
    const sp = new URLSearchParams(href.split('?')[1]);
    const parsed = parseSearchParams(Object.fromEntries(sp));
    expect(toQueryString(parsed)).toBe(`?${sp.toString()}`);
  });

  it.each(searchLinks)('%s (%s) names real titles and services', (_, href) => {
    const sp = new URLSearchParams(href.split('?')[1]);
    for (const t of sp.getAll(KEYS.title)) expect(TITLES).toContain(t);
    for (const s of sp.getAll(KEYS.service)) expect(SERVICES).toContain(s);
  });

  it('points every in-page link at a fragment, and only those render as <a>', () => {
    expect(isHashHref('/#services')).toBe(true);
    expect(isHashHref('/about#sanad')).toBe(true);
    expect(isHashHref('/scholars')).toBe(false);
  });

  it('never uses a bare fragment, which would resolve against the current page', () => {
    for (const [, href] of allLinks) expect(href.startsWith('#')).toBe(false);
  });
});

describe('hero "By service" options', () => {
  it.each(HERO_SERVICE_OPTIONS.map((o) => [o.label, o.value]))(
    '%s → %s is a seeded service slug',
    (_, slug) => {
      expect(SERVICES).toContain(slug);
    },
  );

  it('never collides with a title slug (one select carries both)', () => {
    for (const o of HERO_SERVICE_OPTIONS) expect(TITLES.has(o.value)).toBe(false);
  });
});
