/**
 * The wizard's shape, defined once.
 *
 * Order, slugs, titles and the completion weight each step unlocks all live
 * here so the progress bar, the router, the resume logic and the "what's
 * missing" nudge cannot disagree with each other.
 */
export const STEPS = [
  { slug: 'identity', title: 'About you', blurb: 'Name, photo and a few basics.', weight: 10 },
  {
    slug: 'credentials',
    title: 'Credentials',
    blurb: 'The titles you hold and where you studied.',
    weight: 20,
  },
  {
    slug: 'expertise',
    title: 'Languages',
    blurb: 'What you teach in, and what you specialise in.',
    weight: 5,
  },
  {
    slug: 'services',
    title: 'Services & rates',
    blurb: 'What you offer, and what you charge.',
    weight: 15,
  },
  { slug: 'location', title: 'Where you work', blurb: 'City, travel and online.', weight: 10 },
  {
    slug: 'availability',
    title: 'Availability',
    blurb: 'The days and hours you actually teach.',
    weight: 10,
  },
  {
    slug: 'documents',
    title: 'Verification',
    blurb: 'Certificates, so we can verify you.',
    weight: 10,
  },
  { slug: 'bio', title: 'Your story', blurb: 'A few lines in your own words.', weight: 20 },
] as const;

export type StepSlug = (typeof STEPS)[number]['slug'];

export const STEP_SLUGS = STEPS.map((s) => s.slug) as StepSlug[];

export function stepIndex(slug: string): number {
  return STEP_SLUGS.indexOf(slug as StepSlug);
}

export function isStepSlug(value: string): value is StepSlug {
  return (STEP_SLUGS as string[]).includes(value);
}

export function nextStep(slug: StepSlug): StepSlug | null {
  const i = stepIndex(slug);
  return i >= 0 && i < STEPS.length - 1 ? STEP_SLUGS[i + 1]! : null;
}

export function prevStep(slug: StepSlug): StepSlug | null {
  const i = stepIndex(slug);
  return i > 0 ? STEP_SLUGS[i - 1]! : null;
}

/** Publishing unlocks at 60 — the same figure the DB trigger enforces. */
export const PUBLISH_THRESHOLD = 60;
