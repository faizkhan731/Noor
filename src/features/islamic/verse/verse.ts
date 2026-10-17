import { z } from 'zod';

import { dayNumber } from '../india-date';
import { quoteForDay, type Quote } from '../quotes';

/**
 * The āyah of the day — the pure half: which āyah, the request URL, and a strict
 * parser for the response. The fetch is server-side, in `queries.ts`.
 *
 * Source: AlQuran Cloud (https://alquran.cloud/api), Uthmani script with the
 * Saheeh International translation. It is Qur'anic text from a published
 * edition with a stated translator, which is what docs/06 §1.6 asks of anything
 * we set in Arabic. Anything malformed, too long to set well, or not what was
 * asked for is rejected, and the curated, referenced `QUOTES` list answers
 * instead — never an unsourced line.
 */

export const ALQURAN_ORIGIN = 'https://api.alquran.cloud';
export const ARABIC_EDITION = 'quran-uthmani';
export const TRANSLATION_EDITION = 'en.sahih';

/** Āyāt in the muṣḥaf, numbered 1…6236 across sūrahs. */
export const TOTAL_AYAT = 6236;

/**
 * Coprime with 6236 (= 2² × 1559), so stepping by it from day to day visits every
 * āyah once before repeating, and consecutive days land far apart in the muṣḥaf
 * rather than reading one sūrah in order.
 */
const STRIDE = 2557;
/** Second and third candidates, for a day whose first āyah is not presentable. */
const CANDIDATE_STEP = 2081;
export const CANDIDATES_PER_DAY = 3;

/** The global āyah numbers to try for an India date, in order. Same for every visitor that day. */
export function verseCandidates(dateKey: string): number[] {
  const day = dayNumber(dateKey);
  return Array.from({ length: CANDIDATES_PER_DAY }, (_, i) => {
    const n = (((day * STRIDE + i * CANDIDATE_STEP) % TOTAL_AYAT) + TOTAL_AYAT) % TOTAL_AYAT;
    return n + 1;
  });
}

export function verseUrl(ayah: number): string {
  return `${ALQURAN_ORIGIN}/v1/ayah/${ayah}/editions/${ARABIC_EDITION},${TRANSLATION_EDITION}`;
}

const editionSchema = z.object({
  number: z.number().int(),
  text: z.string().min(1).max(5000),
  numberInSurah: z.number().int().min(1).max(286),
  edition: z.object({
    identifier: z.string(),
    englishName: z.string().min(1).max(80),
  }),
  surah: z.object({
    number: z.number().int().min(1).max(114),
    englishName: z.string().min(1).max(60),
  }),
});

const responseSchema = z.object({
  code: z.literal(200),
  data: z.array(editionSchema).length(2),
});

export type DailyVerse = Quote & {
  /** The translator, for the small credit line — absent for curated quotes. */
  credit?: string;
  source: 'api' | 'curated';
};

/** Limits for setting an āyah well in the card — not a judgement on any āyah. */
export const MAX_TRANSLATION_CHARS = 360;
export const MAX_ARABIC_CHARS = 320;
/** Below this the translation is a lone disjoined-letter āyah ("Alif, Lam, Meem."), which reads as a fragment out of context. */
export const MIN_TRANSLATION_CHARS = 24;

/**
 * AlQuran Cloud's Uthmani text prefixes the first āyah of every sūrah except
 * al-Fātiḥah (where it *is* āyah 1) and at-Tawbah (which has none) with the
 * basmalah. It is not part of that āyah's text, so it is removed — matched by
 * its first word and its four-word length rather than by an exact codepoint
 * string, which varies with the edition's diacritics.
 */
export function stripBasmalah(text: string, surah: number, numberInSurah: number): string {
  if (numberInSurah !== 1 || surah === 1 || surah === 9) return text;
  const words = text.trim().split(/\s+/);
  if (words.length > 4 && words[0]!.startsWith('بِسْمِ')) return words.slice(4).join(' ');
  return text;
}

/**
 * Whether an āyah fits the card. A separate question from validity: an āyah
 * that is too long to set well is still a correct answer, so a day whose
 * candidates are all long is cached as such rather than retried.
 */
export function isPresentable(verse: DailyVerse): boolean {
  return (
    verse.translation.length >= MIN_TRANSLATION_CHARS &&
    verse.translation.length <= MAX_TRANSLATION_CHARS &&
    verse.arabic.length <= MAX_ARABIC_CHARS
  );
}

/** Validate an AlQuran Cloud body for āyah `ayah`; `null` if it is not exactly that. */
export function parseVerseResponse(body: unknown, ayah: number): DailyVerse | null {
  const parsed = responseSchema.safeParse(body);
  if (!parsed.success) return null;

  const arabic = parsed.data.data.find((e) => e.edition.identifier === ARABIC_EDITION);
  const english = parsed.data.data.find((e) => e.edition.identifier === TRANSLATION_EDITION);
  if (!arabic || !english) return null;
  if (arabic.number !== ayah || english.number !== ayah) return null;
  if (
    arabic.surah.number !== english.surah.number ||
    arabic.numberInSurah !== english.numberInSurah
  ) {
    return null;
  }

  const surah = arabic.surah.number;
  const verse = arabic.numberInSurah;
  const arabicText = stripBasmalah(arabic.text, surah, verse).trim();
  const translation = english.text.trim();

  if (arabicText.length === 0) return null;

  return {
    arabic: arabicText,
    translation,
    reference: `Qur’an — Sūrah ${arabic.surah.englishName} ${surah}:${verse}`,
    credit: english.edition.englishName,
    source: 'api',
  };
}

/** The curated fallback for an India date — every entry already carries its reference. */
export function fallbackVerse(dateKey: string): DailyVerse {
  return { ...quoteForDay(new Date(`${dateKey}T00:00:00Z`)), source: 'curated' };
}
