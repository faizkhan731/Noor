import { z } from 'zod';

export const BOOKING_STATUSES = [
  'pending',
  'accepted',
  'declined',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'no_show',
  'expired',
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const createBookingSchema = z.object({
  scholarSlug: z.string().trim().min(1).max(120),
  serviceId: z.coerce.number().int().positive(),
  mode: z.enum(['online', 'offline', 'both']).default('online'),
  startsOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  endsOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  /**
   * Weekly recurrence, 0 = Sunday. Most engagements this marketplace arranges
   * repeat — a hifz class on Tuesdays and Thursdays, Tarawih every night — and
   * without this the schedule gets agreed in chat where nothing can be exported.
   *
   * `undefined` means one-off. An empty array is rejected rather than coerced,
   * because "repeats on no days" is a UI bug, not a request. The DB carries the
   * same rule as a check constraint.
   */
  recursWeeklyOn: z
    .array(z.coerce.number().int().min(0).max(6))
    .min(1)
    .max(7)
    .refine((d) => new Set(d).size === d.length, 'A day cannot be selected twice.')
    .nullable()
    .optional(),
  recursUntil: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  budgetMin: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
  budgetMax: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
  message: z
    .string()
    .trim()
    .min(20, 'Please write a little more so the scholar can judge whether they can help.')
    .max(2000),
});

/**
 * Decline reasons are a closed list, not free text.
 *
 * Structured reasons let a seeker be shown a useful alternative ("out of area"
 * → widen the radius) and let us measure *why* supply fails to meet demand.
 * Free text would be unanalysable and, at volume, unkind.
 */
export const DECLINE_REASONS = [
  { value: 'unavailable', label: 'Not available at that time' },
  { value: 'out_of_area', label: 'Outside the area I cover' },
  { value: 'not_my_service', label: 'Not a service I offer' },
  { value: 'rate', label: 'The budget does not work for me' },
  { value: 'other', label: 'Another reason' },
] as const;

export const declineBookingSchema = z.object({
  bookingId: z.string().uuid(),
  reason: z.enum(['unavailable', 'out_of_area', 'not_my_service', 'rate', 'other']),
  note: z.string().trim().max(500).optional(),
});

export const bookingIdSchema = z.object({ bookingId: z.string().uuid() });

export const confirmBookingSchema = z.object({
  bookingId: z.string().uuid(),
  agreedAmount: z.coerce.number().min(0).max(10_000_000),
  ratePeriod: z.enum(['hour', 'session', 'day', 'month', 'event']),
  /**
   * The agreed start date, **only when it changes**. Absent (or null) means
   * "keep the date already on the booking" — confirming terms used to write
   * `starts_on: null` whenever the panel did not send one, which it never did,
   * so every confirmation erased the date the seeker had asked for and took the
   * calendar export down with it. There is deliberately no way to clear a date
   * from here: an engagement whose terms are agreed has more reason to have a
   * date, not less.
   */
  startsOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please choose a valid date.')
    .nullable()
    .optional(),
});

export const cancelBookingSchema = z.object({
  bookingId: z.string().uuid(),
  reason: z.string().trim().min(3, 'Please say briefly why.').max(500),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type DeclineBookingInput = z.infer<typeof declineBookingSchema>;
