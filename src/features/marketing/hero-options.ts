/**
 * Each value is a real `services.slug`. `tests/unit/hero-search-options.test.ts`
 * checks them against the seeded catalogue, because one of them (`arabic`, for
 * `arabic-teaching`) named nothing for as long as it existed — a menu option
 * that silently searched for everyone.
 */
export const HERO_SERVICE_OPTIONS = [
  { value: 'tarawih', label: 'Tarawih imam' },
  { value: 'imamat', label: 'Imamat (regular)' },
  { value: 'nikah', label: 'Nikah' },
  { value: 'quran-teaching', label: 'Qur’an teaching' },
  { value: 'tajweed', label: 'Tajwid' },
  { value: 'hifz-revision', label: 'Hifz revision' },
  { value: 'arabic-teaching', label: 'Arabic teaching' },
  { value: 'counselling', label: 'Islamic counselling' },
] as const;
