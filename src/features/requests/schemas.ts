import { z } from 'zod';

import {
  NEED_TYPES,
  REQUEST_AUDIENCES,
  TIMES_OF_DAY,
  type NeedType,
  type RequestAudience,
  type TimeOfDay,
} from '@/config/site';

// Cast to the tuple form `z.enum` needs, preserving the literal union rather
// than widening to `string` — the widened version compiles and then fails at the
// Supabase call site, where the column is a Postgres enum.
const NEED_VALUES = NEED_TYPES.map((n) => n.value) as [NeedType, ...NeedType[]];
const AUDIENCE_VALUES = REQUEST_AUDIENCES.map((a) => a.value) as [
  RequestAudience,
  ...RequestAudience[],
];
const TIME_VALUES = TIMES_OF_DAY.map((t) => t.value) as [TimeOfDay, ...TimeOfDay[]];

/**
 * The request composer.
 *
 * Unlike the scholar wizard, this schema is **not** partial-friendly. A request
 * is a single short form that gets posted in one go, and a half-written request
 * on the board is worse than no request: a scholar spends their one application
 * on it and learns nothing.
 */
export const requestSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(4, 'Give your request a short title.')
      .max(120, 'Please keep the title under 120 characters.'),

    needs: z
      .array(z.enum(NEED_VALUES))
      .min(1, 'Choose at least one thing you need.')
      .max(6, 'Choose up to six.'),

    audience: z.enum(AUDIENCE_VALUES),
    mode: z.enum(['online', 'offline', 'both']),
    times: z.array(z.enum(TIME_VALUES)).max(4),

    learnerCount: z.coerce.number().int().min(1).max(500).nullable().optional(),
    learnerGender: z.enum(['male', 'female', 'both']).nullable().optional(),

    cityId: z.coerce.number().int().positive().nullable().optional(),

    // Major units on the wire, minor units in the database — the same rule as
    // the scholar's rates, so a float never crosses the boundary.
    budgetMin: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
    budgetMax: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
    budgetPeriod: z.enum(['hour', 'session', 'day', 'month', 'event']),

    notes: z
      .string()
      .trim()
      .max(2000)
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional(),
  })
  // Checked here for the error message and again by a CHECK constraint, because
  // an offline request with no city cannot be matched to anybody and the
  // database should not be able to hold one.
  .refine((v) => v.mode === 'online' || v.cityId != null, {
    message: 'Choose a city — an in-person request needs somewhere to be.',
    path: ['cityId'],
  })
  .refine((v) => v.budgetMin == null || v.budgetMax == null || v.budgetMax >= v.budgetMin, {
    message: 'The upper figure must be at least the lower one.',
    path: ['budgetMax'],
  });

export type RequestInput = z.infer<typeof requestSchema>;

export const updateRequestSchema = z.object({
  id: z.string().uuid(),
  patch: requestSchema,
});

export const requestStatusSchema = z.object({
  id: z.string().uuid(),
  // `expired` is absent deliberately: it is something time does, not something a
  // seeker chooses, and offering it would let the board be gamed.
  status: z.enum(['open', 'paused', 'fulfilled', 'withdrawn']),
});

/**
 * A scholar's pitch.
 *
 * The 20-character floor is a product decision, not validation theatre: a board
 * where every reply reads "interested" is a board no seeker will open twice. The
 * same floor is a CHECK constraint, so it holds for a direct API call too.
 */
export const applicationSchema = z.object({
  requestId: z.string().uuid(),
  pitch: z
    .string()
    .trim()
    .min(20, 'Please write at least a sentence — a bare “interested” rarely gets a reply.')
    .max(1500, 'Please keep it under 1,500 characters.'),
  quotedAmount: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
  quotedPeriod: z.enum(['hour', 'session', 'day', 'month', 'event']).nullable().optional(),
});

export type ApplicationInput = z.infer<typeof applicationSchema>;

/**
 * `sent` is the seeker's Undo on a shortlist. It used to be absent, so Undo could
 * only send `declined` — and a seeker taking back a click told the scholar they
 * were "not selected".
 */
export const applicationDecisionSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['sent', 'shortlisted', 'declined']),
});

export const withdrawApplicationSchema = z.object({ id: z.string().uuid() });
