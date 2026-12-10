import { z } from 'zod';

/**
 * The city administration form's schema, shared by the client form and the server
 * action (docs/08 §7). A `'use server'` module may only export async functions, so
 * this cannot live beside the action — see `tests/unit/use-server-exports.test.ts`,
 * which fails the build on a non-function export.
 *
 * Every bound below mirrors a constraint added in migration 0038 rather than merely
 * agreeing with it. A value this schema let through would come back as a constraint
 * violation with no field to attach it to, and a value it rejects that the database
 * would have accepted is a field the administrator cannot use.
 */

/**
 * Reserved first-segment routes and root metadata files.
 *
 * The list duplicates `public.is_reserved_path_slug()` deliberately: the database is
 * the boundary and rejects these regardless, and the copy here exists only so the
 * message is "that name is reserved" attached to the slug field instead of a generic
 * internal error. `tests/unit/city-slug.test.ts` asserts the two lists agree by
 * reading the migration, so the duplication cannot rot.
 */
export const RESERVED_PATH_SLUGS = [
  '403',
  'about',
  'admin',
  'api',
  'auth',
  'become-a-scholar',
  'contact',
  'dashboard',
  'faq',
  'join',
  'kitchen-sink',
  'login',
  'onboarding',
  'pricing',
  'privacy',
  'safeguarding',
  'scholars',
  'signup',
  'terms',
  'favicon.ico',
  'manifest.webmanifest',
  'opengraph-image',
  'robots.txt',
  'sitemap.xml',
  '_next',
  '_vercel',
] as const;

/** Matches the `cities_slug_is_path_segment` CHECK in migration 0038. */
export const CITY_SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const citySchema = z
  .object({
    /** Absent on create, present on edit. Never an owner id — see `createAction()`. */
    id: z.coerce.number().int().positive().optional(),
    stateId: z.coerce.number().int().positive({ message: 'Choose a state.' }),
    name: z
      .string()
      .trim()
      .min(2, 'A city needs a name — it is the page heading.')
      .max(80, 'Please keep the name under 80 characters.'),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2, 'The slug is part of the URL, so it needs at least two characters.')
      .max(64, 'Please keep the slug under 64 characters.')
      .regex(
        CITY_SLUG_PATTERN,
        'Lower-case letters, numbers and single hyphens only — this becomes part of the address.',
      )
      .refine(
        (slug) => !RESERVED_PATH_SLUGS.includes(slug as (typeof RESERVED_PATH_SLUGS)[number]),
        {
          message: 'That name is reserved by a page on the site.',
        },
      ),
    /** Nullable: we would rather hold no population than a guess. */
    population: z.coerce.number().int().min(0).max(100_000_000).nullable().optional(),
    lat: z.coerce.number().min(-90).max(90).nullable().optional(),
    lng: z.coerce.number().min(-180).max(180).nullable().optional(),
    isActive: z.boolean(),
  })
  /*
    Both coordinates or neither, which `admin_upsert_city()` also enforces (and
    raises 22023 on). Checked here as well so the message lands on the field: a
    half-set position would put the prayer widget in the Gulf of Guinea and present
    the answer as local prayer times, which migration 0019 is explicit about.
  */
  .superRefine((value, ctx) => {
    const hasLat = value.lat !== null && value.lat !== undefined;
    const hasLng = value.lng !== null && value.lng !== undefined;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: 'custom',
        path: [hasLat ? 'lng' : 'lat'],
        message: 'Give both coordinates or neither — one on its own is not a position.',
      });
    }
  });

export type CityInput = z.infer<typeof citySchema>;

export const cityActiveSchema = z.object({
  id: z.coerce.number().int().positive(),
  isActive: z.boolean(),
});

/**
 * Saving the search on screen (`/scholars`, docs/10 §2). The client sends its own
 * query string and nothing else: the server re-parses and re-resolves it, so the
 * stored form is always the canonical one (`saved-query.ts`) whatever was typed.
 * Bounded well inside `saved_searches_query_size` (migration 0048).
 */
export const saveSearchSchema = z.object({
  search: z.string().max(2000),
});

export const savedSearchNotifySchema = z.object({
  id: z.string().uuid(),
  notify: z.boolean(),
});

export const savedSearchIdSchema = z.object({ id: z.string().uuid() });
