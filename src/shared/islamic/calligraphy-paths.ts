/**
 * Traced calligraphy, as outlines.
 *
 * The `d` below is the real Amiri shaping of نور — HarfBuzz-shaped (initial
 * noon + waw + ra, three distinct contextual glyphs) and converted to outlines
 * from the same Amiri Regular that `lib/fonts.ts` loads. Regenerating it means
 * re-shaping the string against the font; it is not hand-drawn and should not
 * be hand-edited.
 *
 * Outlines rather than live `<span>` text, for two reasons that both bite above
 * the fold:
 *
 *   1. LCP. A watermark set at display size is by far the largest text block on
 *      the page and would become the LCP element. An inline <path> is not an
 *      LCP candidate at all, so the headline stays the thing being measured.
 *   2. Amiri is `preload: false` with `display: swap` (lib/fonts.ts) because it
 *      is normally below the fold. Live text here would either flash in or, on
 *      a machine with no naskh fallback, render as tofu.
 *
 * The word is the brand name — "Noor", light — deliberately not an āyah.
 * docs/06-design-system.md holds that Qur'anic text is never background
 * texture: it appears at readable size, undistorted, and cited, which is what
 * <ArabicQuote> is for.
 */
export type CalligraphyWord = 'noor';

type Calligraphy = {
  /** Outline path data, y-down, already normalised to the viewBox. */
  d: string;
  viewBox: string;
  /** What the letters say — for the comment, not for the accessibility tree. */
  reading: string;
};

export const CALLIGRAPHY: Record<CalligraphyWord, Calligraphy> = {
  noor: {
    reading: 'nūr (نور) — light',
    viewBox: '0 0 1001 805',
    d:
      'M341.0 233.2 Q342.0 229.2 344.0 228.2 Q349.0 226.2 359.0 236.2 Q398.0 276.2 417.0 343.2 ' +
      'Q437.0 412.2 431.0 477.2 Q419.0 565.2 361.0 639.2 Q303.0 714.2 209.0 738.2 ' +
      'Q185.0 745.2 161.0 737.2 Q103.0 717.2 66.5 702.8 Q30.0 688.2 16.0 679.2 ' +
      'Q12.0 676.2 12.0 673.2 Q12.0 669.2 15.0 666.2 Q18.0 663.2 24.0 665.2 Q59.0 675.2 88.0 678.8 ' +
      'Q117.0 682.2 142.0 679.2 Q167.0 676.2 195.5 664.8 Q224.0 653.2 256.0 632.2 ' +
      'Q351.0 571.2 395.0 488.2 Q399.0 482.2 397.0 472.2 Q382.0 419.2 319.0 341.2 ' +
      'Q316.0 336.2 317.0 333.2 Z M819.0 523.2 Q788.0 701.2 630.0 772.2 Q610.0 781.2 591.0 786.8 ' +
      'Q572.0 792.2 555.0 793.2 Q519.0 795.2 427.0 732.2 Q416.0 724.2 420.0 717.2 ' +
      'Q424.0 710.2 434.0 715.2 Q517.0 758.2 643.0 686.2 Q750.0 625.2 789.0 517.2 ' +
      'Q789.0 513.2 786.0 512.2 Q712.0 510.2 679.0 492.2 Q644.0 472.2 653.0 414.2 ' +
      'Q654.0 407.2 656.0 399.8 Q658.0 392.2 661.0 383.2 Q682.0 321.2 723.0 298.2 ' +
      'Q764.0 275.2 792.0 314.2 Q821.0 354.2 825.0 422.2 Q829.0 422.2 832.5 421.8 ' +
      'Q836.0 421.2 840.0 421.2 Q855.0 421.2 858.0 444.2 Q861.0 466.2 855.0 489.2 ' +
      'Q849.0 512.2 840.0 512.2H821.0 Q821.0 515.2 819.0 523.2 Z M771.0 411.2 ' +
      'Q751.0 369.2 723.0 370.2 Q706.0 373.2 696.0 386.2 Q691.0 392.2 698.0 400.2 ' +
      'Q714.0 421.2 767.0 419.2 Q773.0 419.2 771.0 411.2 Z M899.0 301.2 927.0 239.2 ' +
      'Q935.0 221.2 945.0 238.2 Q965.0 275.2 969.0 318.8 Q973.0 362.2 960.0 414.2 ' +
      'Q936.0 512.2 839.0 512.2 Q829.0 512.2 818.0 461.2 Q813.0 435.2 823.0 426.2 ' +
      'Q829.0 421.2 839.0 422.2 Q898.0 425.2 928.0 390.2 Q930.0 388.2 928.0 383.2 ' +
      'Q922.0 355.2 901.0 325.2 Q893.0 314.2 899.0 301.2 Z M908.0 14.2 Q910.0 11.2 916.0 12.2 ' +
      'Q956.0 26.2 987.0 54.2 Q991.0 58.2 988.0 62.2 L941.0 138.2 Q938.0 143.2 931.0 137.2 ' +
      'Q927.0 134.2 910.0 123.2 Q893.0 112.2 861.0 93.2 Q856.0 90.2 859.0 87.2 Z ',
  },
};
