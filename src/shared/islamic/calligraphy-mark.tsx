import { cn } from '@/lib/utils/cn';
import { CALLIGRAPHY, type CalligraphyWord } from './calligraphy-paths';

export type CalligraphyTone = 'ink' | 'ink-quiet' | 'ink-strong' | 'gold';

const TONE_CLASS: Record<CalligraphyTone, string> = {
  ink: 'text-ornament',
  'ink-quiet': 'text-ornament-quiet',
  'ink-strong': 'text-ornament-strong',
  gold: 'text-ornament-gold',
};

type CalligraphyMarkProps = {
  word?: CalligraphyWord;
  tone?: CalligraphyTone;
  className?: string;
};

/**
 * The brand word in Amiri, at architectural scale, as a ground.
 *
 * Purely decorative and unnamed: it is `aria-hidden`, and it deliberately
 * carries no `aria-label`. A `<div>`/`<span>` has no role that supports an
 * accessible name, so the label would be silently discarded — the page already
 * says "Noor" in real text everywhere it matters.
 *
 * Sizing belongs to the caller via className. Give it a positioned ancestor
 * with `overflow-hidden` and no negative inset: at these sizes it is wider than
 * a phone and would otherwise grow the document's scroll width.
 */
export function CalligraphyMark({
  word = 'noor',
  tone = 'ink-quiet',
  className,
}: CalligraphyMarkProps) {
  const mark = CALLIGRAPHY[word];

  return (
    <svg
      aria-hidden="true"
      data-decorative
      role="presentation"
      focusable="false"
      viewBox={mark.viewBox}
      preserveAspectRatio="xMidYMid meet"
      className={cn('pointer-events-none select-none', TONE_CLASS[tone], className)}
    >
      <path d={mark.d} fill="currentColor" fillRule="nonzero" />
    </svg>
  );
}
