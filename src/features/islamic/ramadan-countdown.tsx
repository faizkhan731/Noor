'use client';

import { Moon } from 'lucide-react';

import { useNow } from '@/shared/hooks/use-now';
import { Skeleton } from '@/shared/ui/skeleton';
import { ramadanStatus } from './hijri';
import { useHijriShift } from './use-hijri-shift';

/**
 * Days until Ramadan, or which day of it we are in.
 *
 * Read from the same shifted Umm al-Qura calendar as the date above it
 * (`useHijriShift`), so the visitor's India adjustment moves both together and
 * the countdown can never contradict the date beside it.
 *
 * It is a *calculated* date. Communities that begin the month on local moon
 * sighting may still be a day out, and the copy says so — a countdown that is
 * confidently wrong about when Ramadan starts is worse than no countdown.
 */
export function RamadanCountdown() {
  // Minute resolution so it turns over at India's midnight together with the date.
  const now = useNow(60_000);
  const shift = useHijriShift(now);

  if (now === null || !shift) return <Skeleton className="h-5 w-44" />;

  const status = ramadanStatus(new Date(now), shift.shift);
  if (!status) return null;

  if (status.kind === 'during') {
    return (
      <p className="flex items-center gap-2 text-base font-medium text-accent-text" data-ramadan>
        <Moon className="size-4" aria-hidden="true" />
        Ramadan Mubarak — day {status.day}
      </p>
    );
  }

  return (
    <p className="flex items-center gap-2 text-base text-muted-foreground" data-ramadan>
      <Moon className="size-4" aria-hidden="true" />
      <span>
        Ramadan begins in{' '}
        <span className="font-medium text-foreground" data-tabular data-ramadan-days>
          {status.days} {status.days === 1 ? 'day' : 'days'}
        </span>
        <span className="text-muted-foreground"> by calculation</span>
      </span>
    </p>
  );
}
