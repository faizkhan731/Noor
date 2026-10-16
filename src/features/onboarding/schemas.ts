import { z } from 'zod';

import { SCHOLAR_TITLES, TIMES_OF_DAY, type ScholarTitle, type TimeOfDay } from '@/config/site';

const TITLES = SCHOLAR_TITLES.map((t) => t.value) as [ScholarTitle, ...ScholarTitle[]];
const TIME_VALUES = TIMES_OF_DAY.map((t) => t.value) as [TimeOfDay, ...TimeOfDay[]];

/**
 * Loose on purpose. This is a contact detail we hold, not a login credential —
 * the credential is `auth.users.phone`, verified by OTP (migration 0031).
 * Rejecting "+91 98200 11223" for its spaces would be pedantry about a string
 * nothing authenticates against.
 */
const phoneField = z
  .string()
  .trim()
  .max(32)
  .refine((v) => v === '' || /^[+()\d\s-]{7,}$/.test(v), 'That does not look like a phone number.')
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

/**
 * Every step schema is **partial-friendly**: a scholar filling this in on a
 * phone must be able to save half a step and come back. Only the fields they
 * actually touched are validated, and blanks are stored as null rather than
 * rejected.
 *
 * The completeness rule is enforced once, at publish time, by the score — not
 * by making every step mandatory as you go.
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const identityStepSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your name.').max(120),
  // Both of these land on `profiles`, which only its owner and staff can read, and
  // neither appears in the return type of any public function. That placement is the
  // whole safety story — see migration 0033.
  phone: phoneField,
  addressLine: optionalText(300),
  gender: z.enum(['male', 'female']).nullable().optional(),
  // Optional by construction: `null` is "not stated" and must stay
  // distinguishable from any actual status. A default here would publish a claim
  // the scholar never made.
  maritalStatus: z.enum(['single', 'married', 'divorced', 'widowed']).nullable().optional(),
  // 16 rather than 18: a young Hafiz who has just finished memorisation is a
  // real user. Services involving children are gated on verification, not age.
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .refine(
      (v) => !v || new Date(v) <= new Date(Date.now() - 16 * 365.25 * 24 * 3600 * 1000),
      'You must be at least 16 to list a profile.',
    ),
  avatarUrl: optionalText(500),
});

export const credentialsStepSchema = z.object({
  titles: z.array(z.enum(TITLES)).max(7),
  yearsExperience: z.coerce.number().int().min(0).max(80).nullable().optional(),
  // Free text rather than an enum. "Alimiyat, Darul Uloom Deoband, 2016" and
  // "Fazilat with takhassus in hadith" are both real answers, and an enum here
  // would force every scholar whose path did not fit into the nearest wrong box.
  highestQualification: optionalText(160),
  institutions: z
    .array(
      z.object({
        institutionName: z.string().trim().min(2, 'Enter the institution name.').max(200),
        kind: optionalText(40),
        credential: optionalText(120),
        fromYear: z.coerce.number().int().min(1900).max(2200).nullable().optional(),
        toYear: z.coerce.number().int().min(1900).max(2200).nullable().optional(),
      }),
    )
    .max(10),
});

export const expertiseStepSchema = z.object({
  languages: z.array(z.string().max(10)).max(14),
  specializations: z.array(z.string().trim().max(60)).max(12),
  maslak: optionalText(40),
  madhhab: z
    .enum(['hanafi', 'shafii', 'maliki', 'hanbali', 'jafari', 'zaidi', 'other'])
    .nullable()
    .optional(),
});

export const servicesStepSchema = z.object({
  services: z
    .array(
      z.object({
        serviceId: z.coerce.number().int().positive(),
        mode: z.enum(['online', 'offline', 'both']),
        // Rates arrive as major units from the form and are converted to minor
        // units in the action — the wire format never carries a float.
        rateMin: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
        rateMax: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
        ratePeriod: z.enum(['hour', 'session', 'day', 'month', 'event']),
        teachesGender: z.enum(['male', 'female', 'both']),
      }),
    )
    .max(12),
});

export const locationStepSchema = z.object({
  cityId: z.coerce.number().int().positive().nullable().optional(),
  canRelocate: z.boolean(),
  teachesOnline: z.boolean(),
  teachesOffline: z.boolean(),
  travelRadiusKm: z.coerce.number().int().min(0).max(2000).nullable().optional(),
  teachesGender: z.enum(['male', 'female', 'both']),
  salaryMin: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
  salaryMax: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
  salaryPeriod: z.enum(['hour', 'session', 'day', 'month', 'event']),
});

export const availabilityStepSchema = z.object({
  timezone: z.string().trim().max(64),
  /**
   * The coarse buckets, which are what the board filters on and what most
   * scholars will actually fill in. The weekday grid below stays available for
   * anyone who wants to be precise — one is not a replacement for the other.
   */
  times: z.array(z.enum(TIME_VALUES)).max(4),
  /**
   * "Can you do Imamat?" — an offer, distinct from holding the `imam` title,
   * which is a credential. A Hafiz with no imam title may well lead Tarawih.
   */
  doesImamat: z.boolean(),
  rules: z
    .array(
      z.object({
        weekday: z.coerce.number().int().min(0).max(6),
        startsAt: z.string().regex(/^\d{2}:\d{2}$/),
        endsAt: z.string().regex(/^\d{2}:\d{2}$/),
        mode: z.enum(['online', 'offline', 'both']),
      }),
    )
    .max(40)
    .refine(
      (rules) => rules.every((r) => r.endsAt > r.startsAt),
      'Each window must end after it starts.',
    ),
});

export const bioStepSchema = z.object({
  headline: optionalText(140),
  bio: z.string().trim().max(4000).nullable().optional(),
  videoIntroUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === '' || /^https:\/\//.test(v), 'Please use a full https:// link.')
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
});

export const documentSchema = z.object({
  kind: z.enum([
    'hifz_certificate',
    'alim_certificate',
    'ifta_certificate',
    'qirat_certificate',
    'degree',
    'govt_id',
    'experience_letter',
    'other',
  ]),
  storagePath: z.string().trim().min(1).max(500),
  fileName: z.string().trim().max(255).nullable().optional(),
  mimeType: z.string().trim().max(120).nullable().optional(),
  sizeBytes: z.coerce
    .number()
    .int()
    .positive()
    .max(10 * 1024 * 1024),
  issuedBy: optionalText(200),
  issuedOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

export const publishSchema = z.object({ listed: z.boolean() });

/**
 * The seeker's one screen.
 *
 * Deliberately shorter than any single scholar step. A seeker's cost of joining
 * has to stay near zero — they are the side of the marketplace that can leave
 * and use WhatsApp instead — so only the four facts that make a match possible
 * are required, and everything else is optional.
 *
 * `phone` is validated loosely on purpose: this field is a contact detail we
 * hold, not a login credential (that is `auth.users.phone`, verified by OTP in
 * migration 0031). Rejecting a number because it was typed with spaces would be
 * pedantry about a string nobody authenticates against.
 */
export const seekerProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your name.').max(120),
  phone: z
    .string()
    .trim()
    .max(32)
    .refine(
      (v) => v === '' || /^[+()\d\s-]{7,}$/.test(v),
      'That does not look like a phone number.',
    )
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  cityId: z.coerce.number().int().positive().nullable().optional(),
  avatarUrl: optionalText(500),
});

export type SeekerProfileInput = z.infer<typeof seekerProfileSchema>;

export type IdentityStepInput = z.infer<typeof identityStepSchema>;
export type CredentialsStepInput = z.infer<typeof credentialsStepSchema>;
export type ExpertiseStepInput = z.infer<typeof expertiseStepSchema>;
export type ServicesStepInput = z.infer<typeof servicesStepSchema>;
export type LocationStepInput = z.infer<typeof locationStepSchema>;
export type AvailabilityStepInput = z.infer<typeof availabilityStepSchema>;
export type BioStepInput = z.infer<typeof bioStepSchema>;
export type DocumentInput = z.infer<typeof documentSchema>;
