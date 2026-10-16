'use client';

import { useState } from 'react';

import { cn } from '@/lib/utils/cn';
import { TIMES_OF_DAY, type TimeOfDay } from '@/config/site';
import { Button } from '@/shared/ui/button';
import { ChipToggle, RadioCard } from '@/shared/ui/choice-group';
import { CalendarCheck } from 'lucide-react';

import { FieldError, FieldGroup, FieldHint, Input, Label, Select } from '@/shared/ui/field';
import { saveAvailabilityStep } from '../../actions';
import type { ScholarDraft } from '../../queries';
import { FormSection, StepFrame } from '../step-frame';
import { useStepSave } from '../use-step-save';

const DAYS = [
  { value: 0, short: 'Sun', long: 'Sunday' },
  { value: 1, short: 'Mon', long: 'Monday' },
  { value: 2, short: 'Tue', long: 'Tuesday' },
  { value: 3, short: 'Wed', long: 'Wednesday' },
  { value: 4, short: 'Thu', long: 'Thursday' },
  { value: 5, short: 'Fri', long: 'Friday' },
  { value: 6, short: 'Sat', long: 'Saturday' },
];

// A short list beats a full IANA dropdown of 400 entries for this audience.
const TIMEZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Asia/Karachi',
  'Asia/Dhaka',
  'Europe/London',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
];

type Rule = {
  weekday: number;
  startsAt: string;
  endsAt: string;
  mode: 'online' | 'offline' | 'both';
};

export function AvailabilityStep({ draft }: { draft: ScholarDraft }) {
  const [timezone, setTimezone] = useState(draft.timezone);
  const [days, setDays] = useState<number[]>(
    draft.availability.length > 0
      ? [...new Set(draft.availability.map((a) => a.weekday))]
      : [1, 2, 3, 4, 5],
  );
  const [startsAt, setStartsAt] = useState(draft.availability[0]?.startsAt ?? '17:00');
  const [endsAt, setEndsAt] = useState(draft.availability[0]?.endsAt ?? '20:00');
  const [times, setTimes] = useState<TimeOfDay[]>(draft.availableTimes);
  const [doesImamat, setDoesImamat] = useState(draft.doesImamat);

  const { state, error, autosave, saveNow } = useStepSave(saveAvailabilityStep);

  /**
   * One window applied across chosen days, rather than a per-day grid.
   *
   * Nearly every scholar teaches the same hours on the days they teach, and a
   * 7×24 grid on a phone is unusable. Per-day exceptions belong in the
   * dashboard's availability editor, not in onboarding.
   */
  const build = (
    over: Partial<{
      days: number[];
      startsAt: string;
      endsAt: string;
      timezone: string;
      times: TimeOfDay[];
      doesImamat: boolean;
    }> = {},
  ) => {
    const d = over.days ?? days;
    const s = over.startsAt ?? startsAt;
    const e = over.endsAt ?? endsAt;
    return {
      timezone: over.timezone ?? timezone,
      times: over.times ?? times,
      doesImamat: over.doesImamat ?? doesImamat,
      rules:
        e > s ? d.map<Rule>((weekday) => ({ weekday, startsAt: s, endsAt: e, mode: 'both' })) : [],
    };
  };

  const invalid = endsAt <= startsAt;

  const toggleDay = (value: number) => {
    const next = days.includes(value) ? days.filter((d) => d !== value) : [...days, value].sort();
    setDays(next);
    autosave(build({ days: next }));
  };

  return (
    <StepFrame
      step="availability"
      state={state}
      error={error}
      onContinue={() => void saveNow(build(), '/onboarding/scholar/documents')}
    >
      {/*
        The coarse buckets come first, and the weekday grid below them is
        optional.

        Both exist because they answer different questions. A family filtering
        the directory asks "who can teach in the evening?" — that is this. A
        family about to book asks "is 6pm on Thursday free?" — that is the grid.
        Filling in either one satisfies the completeness score (migration 0033),
        so nobody has to build a timetable on a phone to publish a profile.
      */}
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium text-foreground">
          When are you generally available?
        </legend>
        <div className="flex flex-wrap gap-2">
          {TIMES_OF_DAY.map((t) => (
            <ChipToggle
              key={t.value}
              name="times"
              value={t.value}
              label={t.label}
              checked={times.includes(t.value)}
              onChange={() => {
                const next = times.includes(t.value)
                  ? times.filter((x) => x !== t.value)
                  : [...times, t.value];
                setTimes(next);
                autosave(build({ times: next }));
              }}
            />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          This is what families filter by. Tick everything that is usually true.
        </p>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium text-foreground">Can you do Imamat?</legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <RadioCard
            name="imamat"
            value="yes"
            label="Yes"
            hint="Daily prayers, Jumu‘ah or Tarawih"
            checked={doesImamat}
            onChange={() => {
              setDoesImamat(true);
              autosave(build({ doesImamat: true }));
            }}
          />
          <RadioCard
            name="imamat"
            value="no"
            label="No"
            hint="Teaching only"
            checked={!doesImamat}
            onChange={() => {
              setDoesImamat(false);
              autosave(build({ doesImamat: false }));
            }}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Masjid committees search on this directly — it is a separate question from holding the
          title of Imam.
        </p>
      </fieldset>

      <FormSection
        title="Weekly hours"
        description="Optional. The exact days and hours a family about to book will see."
      >
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-medium text-foreground">
            Which days do you teach?
          </legend>
          <div className="grid grid-cols-4 gap-2 sm:flex sm:flex-wrap">
            {DAYS.map((d) => {
              const on = days.includes(d.value);
              return (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => toggleDay(d.value)}
                  aria-pressed={on}
                  className={cn(
                    'h-11 rounded-lg border px-4 text-sm font-medium transition-[color,background-color,border-color,scale] duration-200 active:scale-[0.97] sm:min-w-16',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] motion-reduce:active:scale-100',
                    on
                      ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                      : 'border-border-strong bg-surface text-subtle-foreground hover:bg-surface-sunken',
                  )}
                >
                  <span aria-hidden="true">{d.short}</span>
                  <span className="sr-only">{d.long}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <FieldGroup>
            <Label htmlFor="from">From</Label>
            <Input
              id="from"
              type="time"
              value={startsAt}
              aria-invalid={invalid ? true : undefined}
              onChange={(e) => {
                setStartsAt(e.target.value);
                autosave(build({ startsAt: e.target.value }));
              }}
            />
          </FieldGroup>
          <FieldGroup>
            <Label htmlFor="to">Until</Label>
            <Input
              id="to"
              type="time"
              value={endsAt}
              aria-invalid={invalid ? true : undefined}
              aria-describedby={invalid ? 'window-error' : undefined}
              onChange={(e) => {
                setEndsAt(e.target.value);
                autosave(build({ endsAt: e.target.value }));
              }}
            />
          </FieldGroup>
        </div>

        {invalid && (
          <FieldError id="window-error">
            The finish time needs to be after the start time.
          </FieldError>
        )}

        <FieldGroup className="max-w-sm">
          <Label htmlFor="tz">Your timezone</Label>
          <Select
            id="tz"
            value={timezone}
            aria-describedby="tz-hint"
            onChange={(e) => {
              setTimezone(e.target.value);
              autosave(build({ timezone: e.target.value }));
            }}
          >
            {TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz.replace('_', ' ')}
              </option>
            ))}
          </Select>
          <FieldHint id="tz-hint">
            Times are shown to families in their own timezone, so this needs to be right.
          </FieldHint>
        </FieldGroup>

        <div className="flex flex-col gap-3 rounded-xl border border-primary/15 bg-tint p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-3 text-sm leading-relaxed text-subtle-foreground">
            <CalendarCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              {days.length === 0 || invalid ? (
                'Choose at least one day and a valid window.'
              ) : (
                <>
                  Families will see you as available{' '}
                  <span className="font-medium text-foreground">
                    {days.length === 7 ? 'every day' : days.map((d) => DAYS[d]!.short).join(', ')}
                  </span>{' '}
                  from{' '}
                  <span className="font-medium text-foreground">
                    {startsAt} to {endsAt}
                  </span>
                  . You can block out specific dates later.
                </>
              )}
            </span>
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="self-start sm:self-center"
            onClick={() => {
              setDays([]);
              autosave(build({ days: [] }));
            }}
          >
            Clear all days
          </Button>
        </div>
      </FormSection>
    </StepFrame>
  );
}
