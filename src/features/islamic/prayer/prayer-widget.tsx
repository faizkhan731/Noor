'use client';

import { useMemo, useState } from 'react';
import { Settings2, Sunrise } from 'lucide-react';

import { cn } from '@/lib/utils/cn';
import { GoldRule } from '@/shared/islamic/gold-rule';
import { useNow } from '@/shared/hooks/use-now';
import { Select } from '@/shared/ui/field';
import { Skeleton } from '@/shared/ui/skeleton';
import { HIJRI_ADJUSTMENTS, type HijriAdjustment } from '../hijri';
import { INDIA_TIME_ZONE } from '../india-date';
import {
  CALCULATION_METHODS,
  MADHABS,
  PRAYER_LABELS,
  PRAYER_ORDER,
  type MadhabValue,
  type MethodValue,
} from './config';
import { usePrayerSettings } from './settings-store';
import { usePrayerDay } from './use-prayer-day';

export type PrayerCity = { id: number; name: string; stateName: string; lat: number; lng: number };

function formatTime(date: Date) {
  return date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: INDIA_TIME_ZONE,
  });
}

function until(target: Date, now: number): string {
  const mins = Math.max(0, Math.round((target.getTime() - now) / 60000));
  if (mins < 60) return `in ${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `in ${h}h` : `in ${h}h ${m}m`;
}

const ADJUSTMENT_LABELS: Record<HijriAdjustment, string> = {
  [-2]: '2 days earlier',
  [-1]: '1 day earlier — usual in India',
  0: 'As calculated (Umm al-Qura)',
  1: '1 day later',
  2: '2 days later',
};

/** The next-prayer panel's box, shared by its skeleton so nothing shifts when it fills. */
const NEXT_BOX = 'rounded-lg border border-primary/20 bg-primary-subtle/50 p-4';

/**
 * Prayer times.
 *
 * From the AlAdhan API for the visitor's chosen city, method and madhab, and —
 * on any failure — calculated on the device with `adhan`, the standard
 * implementation of the same published conventions. Either way the widget is
 * complete, and a one-line note says which source produced the numbers.
 *
 * Location comes from a **city**, not the browser's geolocation API. We already
 * hold coordinates for every city, so there is no permission prompt and no
 * reason to learn anyone's precise position for something a city-level fix
 * answers to the minute.
 */
export function PrayerWidget({ cities }: { cities: PrayerCity[] }) {
  const now = useNow(30_000);
  const [settings, update] = usePrayerSettings();
  const [showSettings, setShowSettings] = useState(false);

  const city = useMemo(
    () => cities.find((c) => c.id === settings.cityId) ?? cities[0],
    [cities, settings.cityId],
  );

  const day = usePrayerDay(city, settings, now);

  // Nothing time-dependent renders until hydration, so there is no mismatch.
  if (now === null || !city || day === null) {
    return (
      <div className="flex flex-col gap-3" aria-hidden="true">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-28 w-full rounded-lg" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" data-prayer-widget>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="type-overline">Prayer times</p>
          <p className="mt-1 font-medium text-foreground">
            {city.name}
            <span className="font-normal text-muted-foreground"> · {city.stateName}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowSettings((v) => !v)}
          aria-expanded={showSettings}
          className="inline-flex items-center gap-1.5 text-base text-muted-foreground hover:text-foreground"
        >
          <Settings2 className="size-4" aria-hidden="true" />
          {showSettings ? 'Done' : 'Adjust'}
        </button>
      </div>

      {showSettings && (
        <div
          id="prayer-settings"
          className="flex flex-col gap-3 rounded-lg border border-border p-4"
        >
          <label className="flex flex-col gap-1.5 text-base">
            <span className="font-medium">City</span>
            <Select
              name="prayer-city"
              value={String(city.id)}
              onChange={(e) => update({ cityId: Number(e.target.value) })}
              className="h-12 text-base"
            >
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}, {c.stateName}
                </option>
              ))}
            </Select>
          </label>

          <label className="flex flex-col gap-1.5 text-base">
            <span className="font-medium">Calculation method</span>
            <Select
              name="prayer-method"
              value={settings.method}
              onChange={(e) => update({ method: e.target.value as MethodValue })}
              className="h-12 text-base"
            >
              {CALCULATION_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                  {'note' in m && m.note ? ` — ${m.note}` : ''}
                </option>
              ))}
            </Select>
          </label>

          <fieldset className="flex flex-col gap-1.5 text-base">
            <legend className="font-medium">Asr</legend>
            {MADHABS.map((m) => (
              <label key={m.value} className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="radio"
                  name="madhab"
                  value={m.value}
                  checked={settings.madhab === m.value}
                  onChange={() => update({ madhab: m.value as MadhabValue })}
                  className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
                />
                <span>
                  <span className="block">{m.label}</span>
                  <span className="block text-sm text-muted-foreground">{m.note}</span>
                </span>
              </label>
            ))}
          </fieldset>

          <label className="flex flex-col gap-1.5 text-base">
            <span className="font-medium">Hijri date</span>
            <Select
              name="hijri-adjustment"
              value={String(settings.hijriAdjustment)}
              onChange={(e) =>
                update({ hijriAdjustment: Number(e.target.value) as HijriAdjustment })
              }
              aria-describedby="hijri-adjustment-hint"
              className="h-12 text-base"
            >
              {HIJRI_ADJUSTMENTS.map((a) => (
                <option key={a} value={a}>
                  {ADJUSTMENT_LABELS[a]}
                </option>
              ))}
            </Select>
            <span id="hijri-adjustment-hint" className="text-sm text-muted-foreground">
              Moves the Hijri date and the Ramadan countdown to match your local moon sighting.
            </span>
          </label>
        </div>
      )}

      {day.status === 'loading' ? (
        // Same boxes as the loaded state, so the card does not jump when AlAdhan answers.
        <div className="flex flex-col gap-4" aria-hidden="true" data-prayer-loading>
          <div className={NEXT_BOX}>
            <Skeleton className="h-4 w-16" />
            <Skeleton className="mt-2 h-8 w-40" />
            <Skeleton className="mt-2 h-4 w-24" />
          </div>
          <div className="flex flex-col">
            {PRAYER_ORDER.map((key) => (
              <div
                key={key}
                className="flex items-center justify-between border-b border-border py-2.5 last:border-b-0"
              >
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-5 w-12" />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          {day.next === undefined ? (
            <div className={NEXT_BOX} aria-hidden="true">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="mt-2 h-8 w-40" />
              <Skeleton className="mt-2 h-4 w-24" />
            </div>
          ) : (
            day.next && (
              <div className={NEXT_BOX} data-next-prayer>
                <p className="text-sm text-muted-foreground">
                  Next{day.next.tomorrow ? ' · tomorrow' : ''}
                </p>
                <p className="mt-0.5 font-display text-2xl text-primary-subtle-foreground">
                  {PRAYER_LABELS[day.next.key]}
                  <span className="ms-2 text-xl text-foreground" data-tabular>
                    {formatTime(day.next.time)}
                  </span>
                </p>
                <p className="mt-0.5 text-base text-muted-foreground">
                  {until(day.next.time, now)}
                  {day.next.tomorrow && day.nextSource !== day.source
                    ? ' · calculated on this device'
                    : ''}
                </p>
              </div>
            )
          )}

          <ul className="flex flex-col">
            {PRAYER_ORDER.map((key) => {
              // Today's list: after Isha the next prayer is tomorrow's Fajr, which
              // is not the Fajr row shown here, so nothing is marked.
              const isNext = day.next?.key === key && !day.next.tomorrow;
              return (
                <li
                  key={key}
                  data-prayer={key}
                  className={cn(
                    'flex items-center justify-between border-b border-border py-2.5 last:border-b-0',
                    isNext && 'font-medium text-foreground',
                  )}
                >
                  <span className="flex items-center gap-2 text-base">
                    {key === 'sunrise' && (
                      <Sunrise className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    )}
                    {PRAYER_LABELS[key]}
                    {key === 'sunrise' && (
                      <span className="text-sm text-muted-foreground">(not a prayer)</span>
                    )}
                  </span>
                  <span className="text-base" data-tabular>
                    {formatTime(day.times[key])}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <GoldRule />

      {/*
        The disclaimer is not boilerplate. Calculated times routinely differ
        from a local masjid's jamā‘ah by several minutes, and a platform that
        presents a computed figure as authoritative is inviting people to pray
        at the wrong time on our say-so. The source line says where *these*
        numbers came from — the API, or this device when the API did not answer.
      */}
      <div className="flex flex-col gap-1">
        <p className="text-sm leading-relaxed text-muted-foreground" data-prayer-source>
          {day.status === 'loading'
            ? 'Fetching times…'
            : day.source === 'aladhan'
              ? 'Times from AlAdhan'
              : 'Calculated on this device'}
        </p>
        <p className="text-sm leading-relaxed text-muted-foreground">
          These are calculated times for {city.name}, shown in India Standard Time. Your local
          masjid may differ by a few minutes — follow their jamā‘ah, not this widget.
        </p>
      </div>
    </div>
  );
}
