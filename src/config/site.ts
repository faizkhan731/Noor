export const siteConfig = {
  name: 'Noor',
  tagline: 'Find a trusted Hafiz, Imam or Islamic teacher near you',
  description:
    'Noor connects the Muslim community with verified Hafiz, Qari, Alim, Mufti, Imam and Islamic teachers. Credentials reviewed by hand. Reviews tied to real engagements.',
  url: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  locale: 'en',
  defaultTimezone: 'Asia/Kolkata',
  defaultCurrency: 'INR',
  contactEmail: 'salam@noor.example',
  /** The verification system has its own name — sanad: the chain of transmission
   *  that authenticates a narration, and by extension a credential. */
  verificationBrand: 'Sanad',
  /**
   * Where video lessons happen (ADR-014). A room is `<roomBaseUrl>/<room name>`,
   * opened in a new tab. Swapping provider is a change to this one value — as long
   * as the new one accepts an arbitrary room name in the path. meet.jit.si may ask
   * the first person in to sign in as host, and its terms are not ours to set.
   */
  videoLessons: { roomBaseUrl: 'https://meet.jit.si' },
} as const;

/**
 * Religious titles a scholar may hold. Deliberately many-to-many: a man is
 * routinely Hafiz *and* Qari *and* Imam (see docs/04-data-model.md §0.2).
 * These are credentials, never authorisation roles.
 */
export const SCHOLAR_TITLES = [
  { value: 'hafiz', label: 'Hafiz', description: 'Has memorised the entire Qur’an' },
  { value: 'qari', label: 'Qari', description: 'Trained in recitation and tajwid' },
  { value: 'alim', label: 'Alim', description: 'Graduate of a full Islamic sciences course' },
  { value: 'maulana', label: 'Maulana', description: 'Respected scholar of Islamic sciences' },
  { value: 'mufti', label: 'Mufti', description: 'Qualified in ifta (juristic guidance)' },
  { value: 'imam', label: 'Imam', description: 'Leads congregational prayer' },
  {
    value: 'teacher',
    label: 'Islamic Teacher',
    description: 'Teaches Qur’an, Arabic or Islamic studies',
  },
] as const;

export type ScholarTitle = (typeof SCHOLAR_TITLES)[number]['value'];

/**
 * Verification tiers. The badge copy must state exactly what was checked —
 * a vague endorsement would be dishonest (PRD TS-8).
 */
export const VERIFICATION_LEVELS = {
  unverified: { label: 'Not verified', rank: 0, explains: 'No credentials submitted yet.' },
  email_verified: { label: 'Email verified', rank: 1, explains: 'Email address confirmed.' },
  id_verified: { label: 'ID verified', rank: 2, explains: 'Government ID reviewed by Noor.' },
  document_verified: {
    label: 'Sanad Verified',
    rank: 3,
    explains: 'Credential certificates reviewed by Noor against the issuing institution.',
  },
  institution_endorsed: {
    label: 'Institution endorsed',
    rank: 4,
    explains: 'Confirmed directly by the issuing institution.',
  },
} as const;

export type VerificationLevel = keyof typeof VERIFICATION_LEVELS;

/**
 * Coarse availability, in the words people actually use.
 *
 * Deliberately not a replacement for `availability_rules`, which stays the
 * precise weekday grid. This is the vocabulary of the registration form and of
 * both sides of the request board — a parent says "evenings", not "18:00–20:00
 * on Tuesdays and Thursdays".
 */
export const TIMES_OF_DAY = [
  { value: 'morning', label: 'Morning', hint: 'Before 12pm' },
  { value: 'afternoon', label: 'Afternoon', hint: '12pm – 4pm' },
  { value: 'evening', label: 'Evening', hint: '4pm – 8pm' },
  { value: 'night', label: 'Night', hint: 'After 8pm' },
] as const;

export type TimeOfDay = (typeof TIMES_OF_DAY)[number]['value'];

/** Who the teaching is for. `children` carries a safeguarding consequence. */
export const REQUEST_AUDIENCES = [
  { value: 'myself', label: 'Myself', hint: 'I am the student' },
  {
    value: 'children',
    label: 'My children',
    // Stated on the form, not buried in a policy page: a seeker choosing this
    // deserves to know why the pool of teachers they see is smaller.
    hint: 'Only Sanad-verified teachers can reply',
  },
  { value: 'family', label: 'My family', hint: 'Adults at home' },
  { value: 'institute', label: 'An institute', hint: 'A school or madrasa' },
  { value: 'masjid', label: 'A masjid', hint: 'Imamat, Tarawih or khutbah' },
] as const;

export type RequestAudience = (typeof REQUEST_AUDIENCES)[number]['value'];

export const APPLICATION_STATUSES = {
  sent: { label: 'Sent', tone: 'neutral' },
  shortlisted: { label: 'Shortlisted', tone: 'success' },
  declined: { label: 'Not selected', tone: 'neutral' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' },
} as const;

export const REQUEST_STATUSES = {
  open: { label: 'Open', tone: 'success' },
  paused: { label: 'Paused', tone: 'neutral' },
  fulfilled: { label: 'Filled', tone: 'primary' },
  expired: { label: 'Expired', tone: 'neutral' },
  withdrawn: { label: 'Closed', tone: 'neutral' },
} as const;

/**
 * What a seeker is looking for, in their words — mapped onto the catalogue.
 *
 * The registration form asks "What do you need?" with answers like "Tarawih
 * Imam" and "Home tuition". Some of those are services, some are credentials,
 * and two of them ("Online classes", "Offline classes") are really a *mode*.
 * This table is the one place that translation lives, so the form can stay in
 * plain language while the database stays normalised.
 */
export const NEED_TYPES = [
  { value: 'quran-teaching', label: 'Qur’an teacher', kind: 'service' },
  { value: 'noorani-qaida', label: 'Noorani Qaida', kind: 'service' },
  { value: 'tajweed', label: 'Tajwid', kind: 'service' },
  { value: 'hifz-revision', label: 'Hifz', kind: 'service' },
  { value: 'arabic-teaching', label: 'Arabic', kind: 'service' },
  { value: 'islamic-studies', label: 'Islamic studies', kind: 'service' },
  { value: 'home-tuition', label: 'Home tuition', kind: 'service' },
  { value: 'imamat', label: 'Imam for a masjid', kind: 'service' },
  { value: 'tarawih', label: 'Tarawih Imam', kind: 'service' },
  { value: 'khutbah', label: 'Friday khutbah', kind: 'service' },
  { value: 'nikah', label: 'Nikah', kind: 'service' },
  { value: 'counselling', label: 'Islamic counselling', kind: 'service' },
] as const;

export type NeedType = (typeof NEED_TYPES)[number]['value'];

/**
 * The "Can teach" checklist on the scholar form.
 *
 * A curated subset of `NEED_TYPES` — the same slugs, so a scholar who ticks
 * "Hifz" is matched against a seeker who asked for it, with no mapping table in
 * between to fall out of step.
 */
export const TEACHABLE_SUBJECTS = [
  'quran-teaching',
  'noorani-qaida',
  'tajweed',
  'hifz-revision',
  'arabic-teaching',
  'islamic-studies',
] as const satisfies readonly NeedType[];
