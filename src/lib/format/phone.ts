/**
 * Phone numbers for display and dialling.
 *
 * Storage is not a display format. `profiles.phone` holds whatever the last
 * writer put there, and `sync_phone_verified` (migration 0031) overwrites it
 * with GoTrue's bare E.164 digits (`919820011223`) every time the auth row is
 * saved — which includes an ordinary email sign-in. Rendered verbatim, that is
 * a twelve-digit string with no `+` that a reader cannot parse and some dialers
 * treat as a local number. So every surface that shows a number goes through
 * here, and the stored value is never trusted to be formatted.
 *
 * Numbers are entered with a country code (the sign-in and profile schemas
 * require one), so the digits always start with it.
 */

const digitsOf = (raw: string): string => raw.replace(/\D/g, '');

/**
 * `+91 98200 11223` for an Indian mobile — the grouping people write and read
 * aloud — and `+<digits>` for anything else, which is unambiguous even where we
 * do not know the local grouping. `null` for an empty or digitless input.
 */
export function formatPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = digitsOf(raw);
  if (!digits) return null;
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return `+${digits}`;
}

/** `tel:+919820011223` — always the full international form, never spaced. */
export function phoneHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = digitsOf(raw);
  return digits ? `tel:+${digits}` : null;
}
