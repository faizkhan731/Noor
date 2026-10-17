import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { QUOTES, quoteForDay } from '@/features/islamic/quotes';
import {
  fallbackVerse,
  isPresentable,
  parseVerseResponse,
  stripBasmalah,
  TOTAL_AYAT,
  verseCandidates,
  verseUrl,
} from '@/features/islamic/verse/verse';

vi.mock('server-only', () => ({}));
const cacheLife = vi.fn();
vi.mock('next/cache', () => ({ cacheLife: (p: string) => cacheLife(p) }));

/** A real AlQuran Cloud response for āyah 1550 (Hūd 11:77), trimmed to the fields we read. */
const body = () => ({
  code: 200,
  data: [
    {
      number: 1550,
      text: 'وَلَمَّا جَآءَتْ رُسُلُنَا لُوطًۭا سِىٓءَ بِهِمْ وَضَاقَ بِهِمْ ذَرْعًۭا وَقَالَ هَٰذَا يَوْمٌ عَصِيبٌۭ',
      numberInSurah: 77,
      edition: {
        identifier: 'quran-uthmani',
        englishName: 'Uthmani',
      },
      surah: {
        number: 11,
        englishName: 'Hud',
      },
    },
    {
      number: 1550,
      text: 'And when Our messengers, [the angels], came to Lot, he was anguished for them and felt for them great discomfort and said, "This is a trying day."',
      numberInSurah: 77,
      edition: {
        identifier: 'en.sahih',
        englishName: 'Saheeh International',
      },
      surah: {
        number: 11,
        englishName: 'Hud',
      },
    },
  ],
});

describe('verseCandidates', () => {
  it('is deterministic for an India date — every visitor gets the same āyah that day', () => {
    expect(verseCandidates('2026-10-18')).toEqual(verseCandidates('2026-10-18'));
    expect(verseCandidates('2026-10-18')).toEqual([5229, 1074, 3155]);
    expect(verseCandidates('2026-10-19')[0]).not.toBe(verseCandidates('2026-10-18')[0]);
  });

  it('always lands on a real āyah number', () => {
    for (let d = 0; d < 800; d += 1) {
      const key = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
      for (const n of verseCandidates(key)) {
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(TOTAL_AYAT);
      }
    }
  });

  it('visits every āyah once before repeating', () => {
    const seen = new Set<number>();
    for (let d = 0; d < TOTAL_AYAT; d += 1) {
      seen.add(verseCandidates(new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10))[0]!);
    }
    expect(seen.size).toBe(TOTAL_AYAT);
  });

  it('asks for the Uthmani text and Saheeh International together', () => {
    expect(verseUrl(262)).toBe(
      'https://api.alquran.cloud/v1/ayah/262/editions/quran-uthmani,en.sahih',
    );
  });
});

describe('parseVerseResponse', () => {
  it('reads a real response into an attributed verse', () => {
    const v = parseVerseResponse(body(), 1550);
    expect(v).toMatchObject({
      reference: 'Qur’an — Sūrah Hud 11:77',
      credit: 'Saheeh International',
      source: 'api',
    });
    // Not the first āyah of the sūrah, so the text is passed through untouched.
    expect(v?.arabic).toBe(body().data[0]!.text);
    expect(v?.translation).toContain('This is a trying day.');
  });

  it('does not depend on the order of the two editions', () => {
    const b = body();
    b.data.reverse();
    expect(parseVerseResponse(b, 1550)?.reference).toBe('Qur’an — Sūrah Hud 11:77');
  });

  it('rejects a different āyah than the one asked for', () => {
    expect(parseVerseResponse(body(), 1551)).toBeNull();
  });

  it('rejects mismatched editions, a missing edition, and malformed bodies', () => {
    const mixed = body();
    mixed.data[1]!.numberInSurah = 78;
    expect(parseVerseResponse(mixed, 1550)).toBeNull();

    const wrongEdition = body();
    wrongEdition.data[1]!.edition.identifier = 'en.pickthall';
    expect(parseVerseResponse(wrongEdition, 1550)).toBeNull();

    for (const bad of [
      null,
      {},
      { code: 404, status: 'NOT FOUND', data: ['Please specify an Ayah number (1 to 6236).'] },
      { code: 200, data: [body().data[0]] },
      { code: 200, data: 'x' },
    ]) {
      expect(parseVerseResponse(bad, 1550), JSON.stringify(bad)).toBeNull();
    }
  });
});

describe('stripBasmalah', () => {
  const basmalahAndAlifLamMim = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ الٓمٓ';

  it('removes the basmalah AlQuran Cloud prefixes to the first āyah of a sūrah', () => {
    expect(stripBasmalah(basmalahAndAlifLamMim, 2, 1)).toBe('الٓمٓ');
  });

  it('keeps it where it is the āyah (al-Fātiḥah 1:1), and away from āyah 1', () => {
    const fatiha = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
    expect(stripBasmalah(fatiha, 1, 1)).toBe(fatiha);
    expect(stripBasmalah(basmalahAndAlifLamMim, 2, 2)).toBe(basmalahAndAlifLamMim);
  });
});

describe('isPresentable', () => {
  const v = () => parseVerseResponse(body(), 1550)!;
  it('accepts an āyah that sets well', () => expect(isPresentable(v())).toBe(true));
  it('rejects a lone disjoined-letter āyah and one too long for the card', () => {
    expect(isPresentable({ ...v(), translation: 'Alif, Lam, Meem.' })).toBe(false);
    expect(isPresentable({ ...v(), translation: 'x'.repeat(361) })).toBe(false);
    expect(isPresentable({ ...v(), arabic: 'ب'.repeat(321) })).toBe(false);
  });
});

describe('fallbackVerse', () => {
  it('is a curated, referenced quote — never unsourced', () => {
    const f = fallbackVerse('2026-10-18');
    expect(f.source).toBe('curated');
    expect(f.reference.length).toBeGreaterThan(0);
    expect(QUOTES).toContainEqual({
      arabic: f.arabic,
      translation: f.translation,
      reference: f.reference,
    });
    expect(f).toMatchObject(quoteForDay(new Date('2026-10-18T00:00:00Z')));
  });
});

describe('getVerseOfDay', () => {
  const realFetch = globalThis.fetch;
  const json = (b: unknown, status = 200) =>
    Promise.resolve(new Response(JSON.stringify(b), { status }));

  beforeEach(() => {
    cacheLife.mockClear();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.restoreAllMocks();
  });

  const load = async () => (await import('@/features/islamic/verse/queries')).getVerseOfDay;

  /** Answers each requested āyah with the fixture, renumbered — a valid body for that āyah. */
  const answerAll = (mutate?: (b: ReturnType<typeof body>) => void) =>
    vi.fn((url: string) => {
      const n = Number(/ayah\/(\d+)\//.exec(url)![1]);
      const b = body();
      for (const e of b.data) e.number = n;
      mutate?.(b);
      return json(b);
    });

  it('returns the API āyah and caches it for days', async () => {
    globalThis.fetch = answerAll() as unknown as typeof fetch;
    const v = await (await load())('2026-10-18');
    expect(v.source).toBe('api');
    expect(v.credit).toBe('Saheeh International');
    expect(cacheLife).toHaveBeenCalledWith('days');
    expect((globalThis.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]![0]).toBe(
      verseUrl(5229),
    );
  });

  it('falls back to the curated list on a network error, cached briefly', async () => {
    globalThis.fetch = vi.fn(() =>
      Promise.reject(new TypeError('fetch failed')),
    ) as unknown as typeof fetch;
    const v = await (await load())('2026-10-18');
    expect(v).toEqual(fallbackVerse('2026-10-18'));
    expect(cacheLife).toHaveBeenCalledWith('minutes');
  });

  it('falls back on a timeout (abort)', async () => {
    globalThis.fetch = vi.fn(() =>
      Promise.reject(new DOMException('The operation was aborted.', 'TimeoutError')),
    ) as unknown as typeof fetch;
    expect((await (await load())('2026-10-18')).source).toBe('curated');
    expect(cacheLife).toHaveBeenCalledWith('minutes');
  });

  it('falls back on an HTTP error or a malformed body', async () => {
    globalThis.fetch = vi.fn(() => json({ code: 503 }, 503)) as unknown as typeof fetch;
    expect((await (await load())('2026-10-18')).source).toBe('curated');
    globalThis.fetch = vi.fn(() => json({ code: 200, data: [] })) as unknown as typeof fetch;
    expect((await (await load())('2026-10-18')).source).toBe('curated');
    expect(cacheLife).not.toHaveBeenCalledWith('days');
  });

  it('tries the next candidate when an āyah is too long, and caches the curated answer if none fit', async () => {
    globalThis.fetch = answerAll((b) => {
      b.data[1]!.text = 'x'.repeat(400);
    }) as unknown as typeof fetch;
    const v = await (await load())('2026-10-18');
    expect((globalThis.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(3);
    expect(v.source).toBe('curated');
    expect(cacheLife).toHaveBeenCalledWith('days');
  });
});
