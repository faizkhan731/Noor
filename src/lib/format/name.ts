/**
 * Honorifics and academic titles that commonly prefix a scholar's name.
 *
 * These must be stripped before deriving initials: "Hafiz Bilal Ahmed" and
 * "Hafiz Suhail Akhtar" would otherwise both monogram to "HA", and on a page of
 * Hafizes every avatar would begin with the same letter — the monogram would
 * carry no information at all.
 *
 * Stored without diacritics or punctuation; matching normalises the input.
 */
const HONORIFICS = new Set([
  'hafiz',
  'haafiz',
  'hafidh',
  'hafiza',
  'hafizah',
  'qari',
  'qaari',
  'qariah',
  'qaria',
  'alim',
  'aalim',
  'alima',
  'alimah',
  'maulana',
  'mawlana',
  'moulana',
  'maulvi',
  'molvi',
  'mufti',
  'muftiya',
  'imam',
  'imaam',
  'ustadh',
  'ustaz',
  'ustad',
  'ustadha',
  'ustaza',
  'sheikh',
  'shaykh',
  'shaikh',
  'sheikha',
  'mualim',
  'muallim',
  'dr',
  'prof',
  'mr',
  'mrs',
  'ms',
]);

const normalise = (word: string) =>
  word
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z]/gi, '')
    .toLowerCase();

/** The name with leading honorifics removed. Never returns empty. */
export function stripHonorifics(fullName: string): string {
  const words = fullName.trim().split(/\s+/);
  let i = 0;
  while (i < words.length - 1 && HONORIFICS.has(normalise(words[i]!))) i += 1;
  const rest = words.slice(i);
  return rest.length > 0 ? rest.join(' ') : fullName.trim();
}

/**
 * Two-letter monogram from the personal name, ignoring honorifics.
 * "Ustadha Nasreen Fatima" → "NF"; "Mufti Zaid Rahmani" → "ZR".
 */
export function getInitials(fullName: string): string {
  const words = stripHonorifics(fullName)
    .split(/\s+/)
    .filter((w) => normalise(w).length > 0);

  if (words.length === 0) return '?';
  if (words.length === 1) return normalise(words[0]!).slice(0, 2).toUpperCase();

  const first = normalise(words[0]!)[0] ?? '';
  const last = normalise(words[words.length - 1]!)[0] ?? '';
  return `${first}${last}`.toUpperCase();
}
