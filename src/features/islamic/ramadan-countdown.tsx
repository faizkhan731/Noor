'use client';

import { Moon } from 'lucide-react';

import { useNow } from '@/shared/hooks/use-now';
import { Skeleton } from '@/shared/ui/skeleton';

/**
 * Days until Ramadan, or which day of it we are in.
 *
 * Computed from `Intl`'s `islamic-umalqura` calendar rather than a hard-coded
 * table, so it does not silently rot after one year.
 *
 * Umm al-Qura is a *calculated* calendar. Communities that begin the month on
 * local moon sighting are routinely a day out, and the copy says so — a
 * countdown that is confidently wrong about when Ramadan starts is worse than
 * no countdown.
 */
function hijriParts(date: Date): { day: number; month: number; year: number } | null {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }).formatToParts(date);

    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const day = get('day');
    const month = get('month');
    const year = get('year');
    return Number.isFinite(day) && Number.isFinite(month) && Number.isFinite(year)
      ? { day, month, year }
      : null;
  } catch {
    return null;
  }
}

const RAMADAN = 9;

export function RamadanCountdown() {
  const now = useNow(60 * 60 * 1000);

  if (now === null) return <Skeleton className="h-5 w-44" aria-hidden="true" />;

  const today = hijriParts(new Date(now));
  if (!today) return null;

  if (today.month === RAMADAN) {
    return (
      <p className="flex items-center gap-2 text-sm font-medium text-accent-text">
        <Moon className="size-4" aria-hidden="true" />
        Ramadan Mubarak — day {today.day}
      </p>
    );
  }

  // Step forward a day at a time until the month flips. Slower than arithmetic
  // on a Hijri epoch, but it uses the same calendar the rest of the app reads,
  // so the two can never disagree. It runs once an hour.
  let days = 0;
  const cursor = new Date(now);
  while (days < 400) {
    days += 1;
    cursor.setDate(cursor.getDate() + 1);
    const parts = hijriParts(cursor);
    if (parts?.month === RAMADAN && parts.day === 1) break;
  }

  if (days >= 400) return null;

  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <Moon className="size-4" aria-hidden="true" />
      <span>
        Ramadan begins in{' '}
        <span className="font-medium text-foreground" data-tabular>
          {days} {days === 1 ? 'day' : 'days'}
        </span>
        <span className="text-muted-foreground"> by calculation</span>
      </span>
    </p>
  );
}
