'use server';

import { updateTag } from 'next/cache';

import { createAction } from '@/lib/actions/create-action';
import { fail, ok } from '@/lib/actions/errors';
import { createClient } from '@/lib/supabase/server';

// Only async functions may be exported from a `'use server'` file — the schemas
// live in ./schemas.ts. See the note at the top of that file.
import { getCatalogue, resolveSearch } from './queries';
import { canonicalQuery, savedSearchLabel } from './saved-query';
import { parseSearchParams, type RawSearchParams } from './search-params';
import {
  cityActiveSchema,
  citySchema,
  savedSearchIdSchema,
  savedSearchNotifySchema,
  saveSearchSchema,
} from './schemas';

/**
 * Administering the city tree (`/admin/cities`, docs/10 §3, migration 0038).
 *
 * The write lives in `features/search` rather than in `features/admin` — which is
 * reads-only since H8 — because this slice owns the cities *reads* and, with them,
 * the cache tags a write has to invalidate: `getCityBySlug`, `getAllCities`,
 * `getScholarsByCity`, `getScholarsByCityAndCategory` and `getCityCategoryPairs` are
 * all here. Putting the write next to them is what stops the drift H8 found twice,
 * where one path invalidated a cache and its twin did not. Same arrangement as
 * testimonials: the read for the console is in `features/admin/queries.ts`, the
 * write is in the slice that owns the data.
 *
 * `auth: 'admin'`, and that is the database's decision rather than this file's:
 * `cities_admin_insert` / `cities_admin_update` are `is_admin()`, so a moderator's
 * write matches no rows however this action is configured. A moderator can still
 * read the list — `cities_staff_read` — which is what they need when a report names
 * a city page.
 */

/**
 * Every cache tag a city write has to invalidate, and why each one.
 *
 * Tags are OR-ed, so an entry tagged `('scholars', 'cities')` is invalidated by
 * either — which is why `cities` alone reaches `getCityCategoryPairs()` and the
 * sitemap. `city:<slug>` is separate because the two per-city result sets
 * (`getScholarsByCity`, `getScholarsByCityAndCategory`) carry `scholars` and
 * `city:<slug>` and **not** `cities`.
 *
 * Both slugs are invalidated on a rename: the old page has to stop existing at the
 * same moment the new one starts, or a stale prerender keeps answering 200 at an
 * address the sitemap no longer contains.
 */
function invalidateCity(slugs: readonly (string | null | undefined)[]): void {
  // `getAllCities`, `getCityBySlug`, `getCityCategoryPairs`, the prayer city list,
  // the popular-cities strip and — through those two — `sitemap.ts`.
  updateTag('cities');
  for (const slug of new Set(slugs.filter((s): s is string => Boolean(s)))) {
    updateTag(`city:${slug}`);
  }
}

/** Postgres error codes the database raises for this write, mapped to a field. */
function describeCityError(code: string | undefined, message: string) {
  switch (code) {
    case '23505':
      return fail('CONFLICT', 'A city already uses that address.', {
        slug: ['Another city already has this slug. City slugs are unique across the site.'],
      });
    case '23514':
      // Zod should have caught these; if one reaches here the two lists disagree.
      return fail('VALIDATION', 'The database refused that name or slug.', {
        slug: ['That slug is not a valid address segment.'],
      });
    case '23503':
      return fail('VALIDATION', 'That state no longer exists.', {
        stateId: ['Choose a state that is still active.'],
      });
    case '22023':
      return fail('VALIDATION', 'Give both coordinates or neither.', {
        lat: ['One coordinate on its own is not a position.'],
      });
    case '22003':
      return fail('VALIDATION', 'Those coordinates are outside the valid range.', {
        lat: ['Latitude is −90 to 90, longitude −180 to 180.'],
      });
    case '42501':
      return fail('FORBIDDEN', 'That change was refused — editing cities is admin-only.');
    default:
      console.error('[city.upsert]', code, message);
      return fail('INTERNAL', 'Could not save that city.');
  }
}

export const upsertCity = createAction(
  {
    name: 'city.upsert',
    schema: citySchema,
    auth: 'admin',
    rateLimit: { bucket: 'admin:city', limit: 60, windowSec: 60 * 60 },
    audit: true,
  },
  async (_ctx, input) => {
    const supabase = await createClient();

    /*
      The previous slug, read before the write. A rename has to invalidate the page
      it is leaving behind as well as the one it is creating, and after the update
      there is no way to find out what it used to be. Read under the caller's own
      session, so a moderator who somehow reached this gets nothing and the write
      below is refused anyway.
    */
    let previousSlug: string | null = null;
    if (input.id) {
      const { data } = await supabase
        .from('cities')
        .select('slug')
        .eq('id', input.id)
        .maybeSingle();
      previousSlug = data?.slug ?? null;
      if (!previousSlug) {
        return fail('NOT_FOUND', 'That city no longer exists.');
      }
    }

    const { data, error } = await supabase.rpc('admin_upsert_city', {
      p_id: input.id,
      p_state_id: input.stateId,
      p_name: input.name,
      p_slug: input.slug,
      p_population: input.population ?? undefined,
      p_lat: input.lat ?? undefined,
      p_lng: input.lng ?? undefined,
      p_is_active: input.isActive,
    });

    if (error) {
      return describeCityError(error.code, error.message);
    }

    invalidateCity([input.slug, previousSlug]);

    return ok({ id: data as number, slug: input.slug, created: !input.id });
  },
);

/**
 * Take a city in or out of the public tree.
 *
 * A single-column update through PostgREST rather than through
 * `admin_upsert_city()`, which is a full replace: a toggle that had to resend the
 * name, slug and coordinates would clobber a concurrent edit with whatever the list
 * page was showing when it rendered. It duplicates none of the upsert's logic —
 * no normalisation, no coordinate handling, no country derivation — and it is
 * authorised by the same `cities_admin_update` policy.
 *
 * There is no delete, by design: `scholars.city_id` and four other columns are
 * `on delete set null`, so deleting a city would silently un-locate every scholar in
 * it. Migration 0038 has no DELETE policy and no DELETE grant, so this is the only
 * way to remove a city from the site — and it is reversible.
 */
export const setCityActive = createAction(
  {
    name: 'city.setActive',
    schema: cityActiveSchema,
    auth: 'admin',
    rateLimit: { bucket: 'admin:city', limit: 60, windowSec: 60 * 60 },
    audit: true,
  },
  async (_ctx, input) => {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from('cities')
      .update({ is_active: input.isActive })
      .eq('id', input.id)
      .select('slug');

    if (error) {
      return describeCityError(error.code, error.message);
    }

    // Zero rows is RLS refusing, not success. Reporting it as success would tell an
    // administrator that a city had left the sitemap when it had not.
    if (!data || data.length === 0) {
      return fail('FORBIDDEN', 'That city could not be changed — admins only.');
    }

    invalidateCity([data[0].slug]);

    return ok({ slug: data[0].slug, isActive: input.isActive });
  },
);

// ─── Saved searches (docs/10 §2, migration 0048) ─────────────────────────────

/** `?title=a&title=b` keeps both values, as Next's own `searchParams` does. */
function rawParams(search: string): RawSearchParams {
  const out: Record<string, string | string[]> = {};
  for (const [key, value] of new URLSearchParams(search)) {
    const prev = out[key];
    out[key] = prev === undefined ? value : [...(Array.isArray(prev) ? prev : [prev]), value];
  }
  return out;
}

/**
 * Save the search on screen, notifying on new matches by default — that is the
 * reason most people save one (docs/03 UF-1: "notify me on new match").
 *
 * Idempotent from the user's side: the same search saved twice returns the
 * existing row rather than an error, because "it is saved" is true either way.
 * The 25-per-user cap and the shape of `query` are enforced by the database.
 */
export const saveSearch = createAction(
  {
    name: 'search.save',
    schema: saveSearchSchema,
    auth: 'authenticated',
    rateLimit: { bucket: 'search:save', limit: 30, windowSec: 60 * 60 },
    audit: true,
  },
  async (ctx, input) => {
    const catalogue = await getCatalogue();
    const resolved = await resolveSearch(parseSearchParams(rawParams(input.search)), catalogue);
    const query = canonicalQuery(resolved);
    if (!query) {
      return fail(
        'VALIDATION',
        'Choose at least one filter first — then we can tell you about new matches.',
      );
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from('saved_searches')
      .insert({
        user_id: ctx.userId!,
        query,
        label: savedSearchLabel(resolved, catalogue),
        notify: true,
      })
      .select('id')
      .single();

    if (error?.code === '23505') {
      const { data: existing } = await supabase
        .from('saved_searches')
        .select('id')
        .eq('user_id', ctx.userId!)
        .eq('query', JSON.stringify(query))
        .maybeSingle();
      if (existing) return ok({ id: existing.id, alreadySaved: true });
    }
    if (error?.code === '23514') {
      return fail(
        'CONFLICT',
        'You can keep up to 25 saved searches. Remove one from your dashboard to save another.',
      );
    }
    if (error || !data) {
      console.error('[search.save]', error?.message);
      return fail('INTERNAL', 'Could not save that search.');
    }
    return ok({ id: data.id, alreadySaved: false });
  },
);

/** Alerts on or off. RLS scopes the row to its owner; the `eq` makes that explicit. */
export const setSavedSearchNotify = createAction(
  {
    name: 'search.saved.notify',
    schema: savedSearchNotifySchema,
    auth: 'authenticated',
    rateLimit: { bucket: 'search:saved', limit: 120, windowSec: 60 * 60 },
  },
  async (ctx, input) => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('saved_searches')
      .update({ notify: input.notify })
      .eq('id', input.id)
      .eq('user_id', ctx.userId!)
      .select('id');
    if (error) {
      console.error('[search.saved.notify]', error.message);
      return fail('INTERNAL', 'Could not change that alert.');
    }
    if (!data?.length) return fail('NOT_FOUND', 'That saved search no longer exists.');
    return ok({ notify: input.notify });
  },
);

export const deleteSavedSearch = createAction(
  {
    name: 'search.saved.delete',
    schema: savedSearchIdSchema,
    auth: 'authenticated',
    rateLimit: { bucket: 'search:saved', limit: 120, windowSec: 60 * 60 },
    audit: true,
  },
  async (ctx, input) => {
    const supabase = await createClient();
    const { error } = await supabase
      .from('saved_searches')
      .delete()
      .eq('id', input.id)
      .eq('user_id', ctx.userId!);
    if (error) {
      console.error('[search.saved.delete]', error.message);
      return fail('INTERNAL', 'Could not remove that saved search.');
    }
    return ok({ id: input.id });
  },
);
