import { SCHOLAR_TITLES, type ScholarTitle } from '@/config/site';

import type { SearchFilters } from './search-params';

/**
 * Turning what a visitor typed into what the database can filter on.
 *
 * Pure — no I/O, no `server-only` — so every rule here is unit-tested
 * (`tests/unit/search-resolve.test.ts`). `queries.ts` fetches the catalogue and
 * the city list and hands them in.
 *
 * Why this exists: the hero's "City or state" field is free text, and the search
 * used to resolve it with an exact slug match. "Hyderabad" (capital H, which is
 * what everybody types) matched nothing and was **silently dropped**, so the
 * visitor got every scholar in India under a heading that did not mention a
 * city at all. The rules now are:
 *
 *  1. A city matches by name or slug, case- and accent-insensitively, with a few
 *     well-known former names ("Bombay", "Calcutta").
 *  2. Failing that, the text may name a **state** — the field's label says "City
 *     or state", so "Uttar Pradesh" must work.
 *  3. Failing both, nothing is silently ignored: the text is reported back as
 *     `unmatched`, with a did-you-mean when one is close, and the page says so.
 *
 * The same honesty applies to `service=` and `category=` values that name nothing
 * in the catalogue — a chip reading "arabic" over an unfiltered result set is a
 * label that lies about what was applied.
 */

export type PlaceCity = {
  id: number;
  name: string;
  slug: string;
  stateName: string;
  stateSlug: string;
  scholarCount: number;
};

export type PlaceState = { id: number; slug: string; name: string };

export type ResolveCatalogue = {
  services: { id: number; slug: string; name: string }[];
  languages: { id: number; code: string; name: string }[];
  states: PlaceState[];
};

export type Unmatched = {
  /** Which URL key carried the value, so the page can offer to remove it. */
  key: 'city' | 'state' | 'service' | 'category';
  text: string;
  /** A close match worth offering, or null. */
  suggestion: { label: string; patch: Partial<SearchFilters> } | null;
};

export type ResolvedSearch<C extends PlaceCity = PlaceCity> = {
  /**
   * Canonical filters: `category` values folded into `titles` / `services`,
   * unknown service slugs and language codes removed. `city` and `state` keep
   * the visitor's text, so a link built from these filters says what they typed.
   */
  filters: SearchFilters;
  city: C | null;
  state: PlaceState | null;
  /** True when the `city` text named a state ("Telangana") rather than a city. */
  stateFromCityText: boolean;
  unmatched: Unmatched[];
};

/** Lower-case, accent-free, hyphens and dots as spaces, whitespace collapsed. */
export function normalizePlace(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[-_.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Names people still type for cities listed under their current name. Keyed by
 * the normalised alias, valued by the city slug — an alias for a city that is not
 * in the list resolves to nothing, so this can never invent a city.
 */
const CITY_ALIASES: Record<string, string> = {
  bombay: 'mumbai',
  calcutta: 'kolkata',
  'new delhi': 'delhi',
  bangalore: 'bengaluru',
  madras: 'chennai',
  calicut: 'kozhikode',
  banaras: 'varanasi',
  benares: 'varanasi',
  poona: 'pune',
};

const COUNTRY_WORDS = new Set(['india', 'bharat']);

function matchesState(state: PlaceState, text: string): boolean {
  return normalizePlace(state.name) === text || normalizePlace(state.slug) === text;
}

function findStateByText(states: PlaceState[], text: string): PlaceState | null {
  if (!text) return null;
  return states.find((s) => matchesState(s, text)) ?? null;
}

/** Levenshtein distance, early-exit above `max`. Inputs here are a few dozen chars. */
export function editDistance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const curr = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const v = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
      curr.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev = curr;
  }
  return prev[b.length]!;
}

/**
 * A did-you-mean for a place that matched nothing: the nearest city or state
 * name within a small edit distance, or the only name that starts with the
 * text. Ties go to the city with more scholars — the likelier intent.
 */
function suggestPlace<C extends PlaceCity>(
  text: string,
  cities: C[],
  states: PlaceState[],
  key: 'city' | 'state',
): Unmatched['suggestion'] {
  if (text.length < 3) return null;
  const budget = text.length <= 4 ? 1 : 2;

  type Candidate = { label: string; value: string; distance: number; weight: number };
  const candidates: Candidate[] = [
    ...cities.map((c) => ({
      label: c.name,
      value: c.slug,
      distance: editDistance(text, normalizePlace(c.name), budget),
      weight: c.scholarCount,
    })),
    ...states.map((s) => ({
      label: s.name,
      value: s.slug,
      distance: editDistance(text, normalizePlace(s.name), budget),
      weight: -1,
    })),
  ];

  const close = candidates
    .filter((c) => c.distance <= budget)
    .sort((a, b) => a.distance - b.distance || b.weight - a.weight);
  if (close[0]) return { label: close[0].label, patch: { [key]: close[0].value } };

  const prefixed = candidates.filter((c) => normalizePlace(c.label).startsWith(text));
  if (prefixed.length === 1) {
    return { label: prefixed[0]!.label, patch: { [key]: prefixed[0]!.value } };
  }
  return null;
}

type PlaceResult<C extends PlaceCity> = {
  city: C | null;
  state: PlaceState | null;
  unmatchedText: string | null;
  suggestion: Unmatched['suggestion'];
};

/**
 * Resolve the free-text `city` field.
 *
 * Accepts "Hyderabad", "hyderabad", "Lucknow, Uttar Pradesh", "Mumbai, India",
 * "new-delhi" and "Telangana". A trailing state narrows a city name that exists
 * in more than one state; a trailing country is ignored.
 */
export function resolvePlaceText<C extends PlaceCity>(
  raw: string,
  cities: C[],
  states: PlaceState[],
): PlaceResult<C> {
  const parts = raw
    .split(',')
    .map(normalizePlace)
    .filter(Boolean)
    .filter((p, i, all) => !(i > 0 && i === all.length - 1 && COUNTRY_WORDS.has(p)));

  const none: PlaceResult<C> = { city: null, state: null, unmatchedText: null, suggestion: null };
  if (parts.length === 0) return none;

  const head = parts[0]!;
  const stateHint = parts.length > 1 ? findStateByText(states, parts[1]!) : null;
  const aliasSlug = CITY_ALIASES[head];

  let matches = cities.filter(
    (c) =>
      normalizePlace(c.name) === head ||
      normalizePlace(c.slug) === head ||
      (aliasSlug !== undefined && c.slug === aliasSlug),
  );
  if (matches.length > 1 && stateHint) {
    const narrowed = matches.filter((c) => c.stateSlug === stateHint.slug);
    if (narrowed.length > 0) matches = narrowed;
  }
  if (matches.length > 0) {
    const city = [...matches].sort((a, b) => b.scholarCount - a.scholarCount)[0]!;
    return { ...none, city };
  }

  const state = findStateByText(states, head);
  if (state) return { ...none, state };

  // "Somewhere, Telangana": the state is real, the town is not one we list.
  // Apply the state — it is what the visitor meant at the coarser grain — and
  // still report the town, so the narrowing is visible rather than assumed.
  return {
    city: null,
    state: stateHint,
    unmatchedText: raw.split(',')[0]!.trim() || raw.trim(),
    suggestion: suggestPlace(head, cities, states, 'city'),
  };
}

const TITLE_VALUES = new Set<string>(SCHOLAR_TITLES.map((t) => t.value));

/**
 * The single resolution step every search goes through.
 *
 * `cities` is only consulted when there is a `city` value, so callers may pass
 * an empty list when they know there is none.
 */
export function resolveSearchFilters<C extends PlaceCity>(
  input: SearchFilters,
  catalogue: ResolveCatalogue,
  cities: C[],
): ResolvedSearch<C> {
  const unmatched: Unmatched[] = [];
  const serviceSlugs = new Set(catalogue.services.map((s) => s.slug));
  const languageCodes = new Set(catalogue.languages.map((l) => l.code));

  // `category` is the hero's one-select vocabulary: titles and services share a
  // namespace (asserted disjoint in supabase/tests/taxonomy.test.sql), so a slug
  // is whichever one it names. Folded in here, so everything downstream — chips,
  // the panel's ticked boxes, pagination links — speaks `title=` / `service=`.
  const titles = [...input.titles];
  const services: string[] = [];
  for (const slug of [...input.services, ...input.categories]) {
    if (TITLE_VALUES.has(slug)) {
      if (!titles.includes(slug as ScholarTitle)) titles.push(slug as ScholarTitle);
    } else if (serviceSlugs.has(slug) || serviceSlugs.size === 0) {
      // An empty catalogue means the read failed, not that nothing is offered:
      // keep the slug rather than tell the visitor it names nothing.
      if (!services.includes(slug)) services.push(slug);
    } else {
      const fromCategory = !input.services.includes(slug);
      unmatched.push({
        key: fromCategory ? 'category' : 'service',
        text: slug,
        suggestion: null,
      });
    }
  }

  const filters: SearchFilters = {
    ...input,
    titles,
    services,
    categories: [],
    // A language code we do not hold is dropped quietly: these only arrive from
    // the panel's own checkboxes, never from free text.
    languages:
      languageCodes.size === 0
        ? input.languages
        : input.languages.filter((code) => languageCodes.has(code)),
  };

  let city: C | null = null;
  let state: PlaceState | null = null;
  let stateFromCityText = false;

  if (input.state && catalogue.states.length > 0) {
    state = findStateByText(catalogue.states, normalizePlace(input.state));
    if (!state) {
      unmatched.push({
        key: 'state',
        text: input.state,
        suggestion: suggestPlace(normalizePlace(input.state), [], catalogue.states, 'state'),
      });
    }
  }

  // With no places to match against at all, the lists failed to load (the
  // reads return empty on error) — and "Lucknow isn't a city we list" would be a
  // false statement about the catalogue, not about the visitor's text.
  const placesKnown = cities.length > 0 || catalogue.states.length > 0;

  if (input.city && placesKnown) {
    const place = resolvePlaceText(input.city, cities, catalogue.states);
    city = place.city;
    if (!state && place.state) {
      state = place.state;
      stateFromCityText = true;
    }
    if (place.unmatchedText !== null) {
      unmatched.push({ key: 'city', text: place.unmatchedText, suggestion: place.suggestion });
    }
  }

  return { filters, city, state, stateFromCityText, unmatched };
}
