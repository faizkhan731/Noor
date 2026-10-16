import { z } from 'zod';

/**
 * Shared by the contact form's client validation and by the server action, which
 * is the point of keeping it in its own module: one schema, both sides (docs/08
 * §7). A `'use server'` file may only export async functions, so the schema
 * cannot live beside the action and still be importable by the form.
 */

export const CONTACT_TOPICS = [
  { value: 'support', label: 'General support' },
  { value: 'safeguarding', label: 'Safeguarding concern' },
  { value: 'verification', label: 'Verification or appeal' },
  { value: 'press', label: 'Press or partnership' },
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number]['value'];

export const contactFormSchema = z.object({
  topic: z.enum(['support', 'safeguarding', 'verification', 'press']),
  name: z.string().trim().min(1, 'Please tell us your name.').max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('That does not look like an email address.')
    .max(254),
  message: z
    .string()
    .trim()
    // The floor matches the CHECK constraint in migration 0035. Ten characters is
    // low enough not to obstruct "he called my daughter" and high enough that "hi"
    // does not consume one of three hourly submissions.
    .min(10, 'Please give us a little more to go on — at least a sentence.')
    .max(4000, 'Please keep this under 4000 characters.'),
  /**
   * The honeypot (PRD C11).
   *
   * Named `company` because that is what a form-filling bot expects to find and a
   * human never sees. Required to be *empty*: `.max(0)` fails validation with the
   * generic message rather than telling the bot which field gave it away.
   *
   * It is checked in the schema rather than in the handler on purpose — Zod runs
   * inside `createAction()` before the handler, so a stuffed honeypot never reaches
   * the database at all.
   */
  company: z.string().max(0).optional(),
  turnstileToken: z.string().optional(),
});

export type ContactFormInput = z.infer<typeof contactFormSchema>;

/* ─── Testimonials (PRD C8: "admin-curated") ─────────────────────────────────
 *
 * The home page's only content with no editor, which meant the one section of
 * `/` that speaks in a family's own voice could be changed only by a migration.
 *
 * The bounds mirror the database rather than merely agreeing with it: `quote` has
 * a `length(quote) <= 600` CHECK and `rating` a `between 1 and 5` CHECK
 * (migration 0005), so a value this schema let through would come back as a
 * constraint violation with no field to attach it to.
 */
export const testimonialSchema = z.object({
  /** Absent on create, present on update. Never an owner id — see `createAction()`. */
  id: z.string().uuid().optional(),
  quote: z
    .string()
    .trim()
    .min(20, 'A testimonial needs at least a sentence.')
    .max(600, 'Please keep this under 600 characters.'),
  authorName: z.string().trim().min(2, 'Whose words are these?').max(120),
  authorRole: z.string().trim().max(120).optional(),
  authorCity: z.string().trim().max(120).optional(),
  /**
   * Nullable on purpose: not every testimonial carries a star rating, and
   * inventing five stars for one that does not is the kind of small dishonesty
   * that a trust platform cannot afford.
   */
  rating: z.coerce.number().int().min(1).max(5).nullable().optional(),
  isPublished: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(999),
});

export type TestimonialInput = z.infer<typeof testimonialSchema>;

export const deleteTestimonialSchema = z.object({ id: z.string().uuid() });
