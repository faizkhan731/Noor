'use client';

import { useNow } from '@/shared/hooks/use-now';
import { formatHijri, hijriNote } from './hijri';
import { useHijriShift } from './use-hijri-shift';

/**
 * The companion's Hijri date — the client half of `HijriDate`.
 *
 * It first renders exactly what the cached server render computed with the site
 * default adjustment (`initial`), so hydration has nothing to disagree about:
 * `useNow` and the settings store both report their server snapshots during
 * hydration. Only afterwards does it read the clock, the visitor's adjustment
 * and AlAdhan's date. With the default adjustment on the same day the text does
 * not change at all; otherwise it changes once, in place, on the same line box.
 */
export function HijriToday({
  initial,
  className,
}: {
  initial: { text: string; note: string };
  className?: string;
}) {
  const now = useNow(60_000);
  const shift = useHijriShift(now);

  const text = now !== null && shift ? formatHijri(new Date(now), shift.shift) : initial.text;
  const note = shift ? hijriNote(shift.adjustment) : initial.note;

  return (
    <>
      <p className={className} data-hijri-date>
        {text}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground" data-hijri-note>
        {note}
      </p>
    </>
  );
}
