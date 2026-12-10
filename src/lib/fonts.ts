import { Amiri, Figtree, Fraunces } from 'next/font/google';

/**
 * Display — warm editorial serif. Heritage without pastiche.
 * Fraunces' default axes (WONK 0 / SOFT 0) are the restrained cut we want; we do
 * not request the optical axes, which would add weight for no visual gain here.
 */
export const fontDisplay = Fraunces({
  variable: '--font-fraunces',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
});

/** UI and body — Figtree (ADR-013): friendly, open apertures, legible at 18px. */
export const fontSans = Figtree({
  variable: '--font-figtree',
  subsets: ['latin'],
  display: 'swap',
});

/**
 * Quranic and Arabic passages — proper naskh. The only acceptable face for āyāt.
 * Not preloaded: it appears below the fold on most routes, and blocking the
 * critical path for a decorative-position quote would cost us LCP.
 */
export const fontArabic = Amiri({
  variable: '--font-amiri',
  subsets: ['arabic'],
  weight: ['400', '700'],
  display: 'swap',
  preload: false,
});

export const fontVariables = [fontDisplay.variable, fontSans.variable, fontArabic.variable].join(
  ' ',
);
