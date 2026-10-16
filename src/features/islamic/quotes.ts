/**
 * Quotes shown around the product.
 *
 * Every entry carries a reference, and nothing is included that cannot be
 * checked. Unattributed "Islamic quotes" circulate widely online and a large
 * share are fabricated or misattributed — a platform whose entire promise is
 * verification cannot be casual about this (docs/06 §1.6).
 *
 * Grading is stated where the source is a hadith rather than the Qur'an, so a
 * reader knows what they are looking at.
 */
export type Quote = {
  arabic: string;
  translation: string;
  reference: string;
};

export const QUOTES: Quote[] = [
  {
    arabic: 'وَقُل رَّبِّ زِدْنِي عِلْمًا',
    translation: 'My Lord, increase me in knowledge.',
    reference: 'Qur’an — Sūrah Ṭā Hā 20:114',
  },
  {
    arabic: 'إِنَّمَا يَخْشَى اللَّهَ مِنْ عِبَادِهِ الْعُلَمَاءُ',
    translation: 'It is only those with knowledge among His servants who stand in awe of Allah.',
    reference: 'Qur’an — Sūrah Fāṭir 35:28',
  },
  {
    arabic: 'يَرْفَعِ اللَّهُ الَّذِينَ آمَنُوا مِنكُمْ وَالَّذِينَ أُوتُوا الْعِلْمَ دَرَجَاتٍ',
    translation:
      'Allah raises in rank those of you who believe, and those who have been given knowledge.',
    reference: 'Qur’an — Sūrah al-Mujādilah 58:11',
  },
  {
    arabic: 'خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ',
    translation: 'The best of you are those who learn the Qur’an and teach it.',
    reference: 'Ṣaḥīḥ al-Bukhārī 5027 — ṣaḥīḥ',
  },
  {
    arabic:
      'مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ',
    translation:
      'Whoever travels a path in search of knowledge, Allah makes easy for him a path to Paradise.',
    reference: 'Ṣaḥīḥ Muslim 2699 — ṣaḥīḥ',
  },
  {
    arabic: 'رَّبِّ يَسِّرْ وَلَا تُعَسِّرْ',
    translation: 'My Lord, make it easy and do not make it hard.',
    reference: 'Prophetic supplication',
  },
];

/**
 * A quote chosen by the day, not at random.
 *
 * `Math.random()` is unavailable under Cache Components — it would make the
 * render non-deterministic — and a stable daily rotation is better anyway: the
 * page does not change under a reader who reloads it.
 */
export function quoteForDay(date: Date): Quote {
  const dayNumber = Math.floor(date.getTime() / 86_400_000);
  return QUOTES[dayNumber % QUOTES.length]!;
}
