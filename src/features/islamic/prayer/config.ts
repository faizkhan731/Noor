/**
 * Prayer-time calculation settings.
 *
 * Every one of these is a **user choice**, never an assumption. Two Muslims in
 * the same street can legitimately hold different times: Hanafi Asr falls
 * roughly 60–90 minutes after Shafi'i Asr, and Fajr/Isha angles vary by
 * convention. Picking one silently and presenting it as "the" time would be
 * wrong in a way that matters — people may pray by it.
 */

export const CALCULATION_METHODS = [
  {
    value: 'Karachi',
    label: 'University of Islamic Sciences, Karachi',
    note: 'Common across the Indian subcontinent',
  },
  { value: 'MuslimWorldLeague', label: 'Muslim World League', note: 'Widely used in Europe' },
  { value: 'UmmAlQura', label: 'Umm al-Qura, Makkah', note: 'Saudi Arabia' },
  { value: 'Egyptian', label: 'Egyptian General Authority', note: 'Egypt, Syria, parts of Africa' },
  { value: 'Dubai', label: 'Dubai', note: 'UAE' },
  { value: 'Qatar', label: 'Qatar' },
  { value: 'Kuwait', label: 'Kuwait' },
  { value: 'Singapore', label: 'Singapore', note: 'Also used in Malaysia' },
  { value: 'Turkey', label: 'Diyanet', note: 'Turkey' },
  { value: 'Tehran', label: 'Institute of Geophysics, Tehran' },
  {
    value: 'NorthAmerica',
    label: 'ISNA',
    note: 'North America. Widely used, though its angles are disputed',
  },
  {
    value: 'MoonsightingCommittee',
    label: 'Moonsighting Committee',
    note: 'Seasonal adjustment; better at high latitude',
  },
] as const;

export type MethodValue = (typeof CALCULATION_METHODS)[number]['value'];

export const MADHABS = [
  {
    value: 'shafi',
    label: 'Shafi‘i, Maliki, Hanbali',
    note: 'Asr when an object’s shadow equals its own length',
  },
  {
    value: 'hanafi',
    label: 'Hanafi',
    note: 'Asr when the shadow reaches twice the object’s length',
  },
] as const;

export type MadhabValue = (typeof MADHABS)[number]['value'];

export type PrayerSettings = {
  method: MethodValue;
  madhab: MadhabValue;
  cityId: number | null;
};

/**
 * Karachi + Hanafi is the default only because the seeded launch cities are in
 * India, where that pairing is the most common. It is a starting point shown
 * with a visible control to change it — not a claim about anyone's practice.
 */
export const DEFAULT_SETTINGS: PrayerSettings = {
  method: 'Karachi',
  madhab: 'hanafi',
  cityId: null,
};

export const SETTINGS_KEY = 'noor:prayer-settings';

export const PRAYER_LABELS = {
  fajr: 'Fajr',
  sunrise: 'Sunrise',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
} as const;

export type PrayerKey = keyof typeof PRAYER_LABELS;

/** Sunrise is shown for orientation but is not a prayer. */
export const PRAYER_ORDER: PrayerKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

export function loadSettings(): PrayerSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PrayerSettings>;
    return {
      method: (CALCULATION_METHODS.some((m) => m.value === parsed.method)
        ? parsed.method
        : DEFAULT_SETTINGS.method) as MethodValue,
      madhab: (MADHABS.some((m) => m.value === parsed.madhab)
        ? parsed.madhab
        : DEFAULT_SETTINGS.madhab) as MadhabValue,
      cityId: typeof parsed.cityId === 'number' ? parsed.cityId : null,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: PrayerSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Private mode can refuse storage; the widget still works for this visit.
  }
}
