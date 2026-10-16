/**
 * Money is stored as bigint minor units + ISO currency code (docs/04 §0.6).
 * Never a float — ₹15,000.10 as a double is a rounding bug waiting for a
 * quarterly reconciliation to find.
 */

export type RatePeriod = 'hour' | 'session' | 'day' | 'month' | 'event';

const PERIOD_LABEL: Record<RatePeriod, string> = {
  hour: 'hour',
  session: 'session',
  day: 'day',
  month: 'month',
  event: 'event',
};

function formatMinor(minor: number, currency: string, locale = 'en-IN') {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(minor / 100);
}

/**
 * Scholars think in ranges — "₹15,000–20,000 per month" — not point values, so
 * a range is the primary shape and a single figure is the degenerate case.
 */
export function formatSalaryRange(
  minMinor: number | null,
  maxMinor: number | null,
  currency: string,
  period: RatePeriod,
  locale = 'en-IN',
): string | null {
  if (minMinor == null && maxMinor == null) return null;
  const per = PERIOD_LABEL[period];

  if (minMinor != null && maxMinor != null && minMinor !== maxMinor) {
    // Only the upper bound carries the symbol: "₹15,000–20,000" reads faster
    // than repeating it, and the currency is unambiguous from the first figure.
    const lo = formatMinor(minMinor, currency, locale);
    const hi = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(maxMinor / 100);
    return `${lo}–${hi} / ${per}`;
  }

  const single = (minMinor ?? maxMinor)!;
  return `${formatMinor(single, currency, locale)} / ${per}`;
}

/** "From ₹15,000 / month" — used where space allows only one figure. */
export function formatFromRate(
  minMinor: number | null,
  currency: string,
  period: RatePeriod,
  locale = 'en-IN',
): string | null {
  if (minMinor == null) return null;
  return `From ${formatMinor(minMinor, currency, locale)} / ${PERIOD_LABEL[period]}`;
}
