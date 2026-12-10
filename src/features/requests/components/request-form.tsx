'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { NEED_TYPES, REQUEST_AUDIENCES, TIMES_OF_DAY } from '@/config/site';
import { useResilientRouter } from '@/shared/navigation/resilient-router';
import { CheckboxCard, ChipToggle, ChoiceGroup, RadioCard } from '@/shared/ui/choice-group';
import { Button } from '@/shared/ui/button';
import { Input, Label, Select, Textarea } from '@/shared/ui/field';

import { createRequest, updateRequest } from '../actions';
import { EMPTY_REQUEST, type RequestFormValues } from '../form-values';
import type { RequestInput } from '../schemas';

const PERIODS = [
  { value: 'month', label: 'per month' },
  { value: 'hour', label: 'per hour' },
  { value: 'session', label: 'per session' },
  { value: 'day', label: 'per day' },
  { value: 'event', label: 'per event' },
] as const;

const MODES = [
  { value: 'online', label: 'Online', hint: 'Video call' },
  { value: 'offline', label: 'In person', hint: 'At home or at a masjid' },
  { value: 'both', label: 'Either', hint: 'Whatever suits the teacher' },
] as const;

/**
 * The request composer, used in three places: the last step of seeker
 * onboarding, "post a request", and editing one.
 *
 * One component rather than three, because the shape of a request is the thing
 * the whole board depends on — three copies would drift, and the one that
 * drifted would be the one producing unmatched requests.
 *
 * All state is local and submission is a single action. Unlike the scholar
 * wizard there is no autosave: this is one short screen, and a half-saved
 * request appearing on the board is worse than a lost draft. A scholar spends
 * one of twenty daily applications on whatever they read.
 */
export function RequestForm({
  cities,
  initial = EMPTY_REQUEST,
  requestId,
  submitLabel = 'Post request',
  onDone,
}: {
  cities: { id: number; name: string; stateName: string }[];
  initial?: RequestFormValues;
  /** Present means edit; absent means create. */
  requestId?: string;
  submitLabel?: string;
  /** Where to go afterwards. Defaults to the seeker's request list. */
  onDone?: (id: string) => void;
}) {
  const router = useRouter();
  // Push and replace go through the guarded navigator: a programmatic
  // navigation on Next 16.2.12 sometimes never commits, which would leave the
  // reader on the form they just submitted with no sign anything happened.
  // See `shared/navigation/resilient-router.ts`.
  const nav = useResilientRouter();
  const [v, setV] = useState<RequestFormValues>(initial);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof RequestFormValues>(key: K, value: RequestFormValues[K]) =>
    setV((prev) => ({ ...prev, [key]: value }));

  const toggle = <T extends string>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value];

  // Cities grouped by state: a flat list of several hundred names is unusable,
  // and duplicated city names across states are ambiguous without it.
  const byState = cities.reduce<Map<string, typeof cities>>((acc, c) => {
    acc.set(c.stateName, [...(acc.get(c.stateName) ?? []), c]);
    return acc;
  }, new Map());

  const num = (s: string) => (s.trim() === '' ? null : Number(s));

  const submit = () => {
    setError(null);
    setFieldErrors({});

    const payload: RequestInput = {
      title: v.title,
      needs: v.needs,
      audience: v.audience,
      mode: v.mode,
      times: v.times,
      learnerCount: num(v.learnerCount),
      learnerGender: v.learnerGender === '' ? null : v.learnerGender,
      cityId: num(v.cityId),
      budgetMin: num(v.budgetMin),
      budgetMax: num(v.budgetMax),
      budgetPeriod: v.budgetPeriod,
      notes: v.notes.trim() === '' ? null : v.notes,
    };

    startTransition(async () => {
      const result = requestId
        ? await updateRequest({ id: requestId, patch: payload })
        : await createRequest(payload);

      if (!result.ok) {
        setError(result.error.message);
        setFieldErrors(result.error.fields ?? {});
        // Both: the toast is seen even if the error text is off-screen on a
        // phone, and the inline message survives the toast timing out.
        toast.error(result.error.message);
        return;
      }

      toast.success(requestId ? 'Your request was updated.' : 'Your request is live.');

      // No `router.refresh()` after the push, deliberately.
      //
      // `refresh()` re-fetches the route you are *currently on* and cancels the
      // navigation already in flight — the toast said "your request is live"
      // and the form just sat there. The same race is documented the other way
      // round in `login-form.tsx`. The destination is a dynamic route rendered
      // inside Suspense, so it fetches fresh server data on arrival anyway;
      // there is nothing for a refresh to fix.
      if (onDone) {
        // Staying on this page, so a refresh is the only way the new data shows.
        onDone(result.data.id);
        router.refresh();
      } else {
        nav.push(`/dashboard/my-requests/${result.data.id}`);
      }
    });
  };

  const err = (field: string) => fieldErrors[field]?.[0];

  return (
    <form
      className="flex flex-col gap-7"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      // Validation lives in the schema and in the database. `noValidate` stops
      // the browser's own bubbles from firing first and hiding ours.
      noValidate
    >
      <div className="flex flex-col gap-2">
        <Label className="text-lg" htmlFor="req-title">
          What are you looking for?
        </Label>
        <Input
          className="h-14"
          id="req-title"
          value={v.title}
          maxLength={120}
          placeholder="Need a Qur’an teacher for two children, evenings"
          onChange={(e) => set('title', e.target.value)}
          aria-describedby={err('title') ? 'req-title-error' : undefined}
          aria-invalid={err('title') ? true : undefined}
        />
        {err('title') && (
          <p id="req-title-error" role="alert" className="text-base text-[var(--danger-text)]">
            {err('title')}
          </p>
        )}
      </div>

      <ChoiceGroup
        legend="What do you need?"
        hint="Choose up to six."
        columns={3}
        error={err('needs')}
      >
        {NEED_TYPES.map((n) => (
          <CheckboxCard
            key={n.value}
            name="needs"
            value={n.value}
            label={n.label}
            checked={v.needs.includes(n.value)}
            onChange={() => set('needs', toggle(v.needs, n.value))}
          />
        ))}
      </ChoiceGroup>

      <ChoiceGroup legend="Who is it for?" columns={3} error={err('audience')}>
        {REQUEST_AUDIENCES.map((a) => (
          <RadioCard
            key={a.value}
            name="audience"
            value={a.value}
            label={a.label}
            hint={a.hint}
            checked={v.audience === a.value}
            onChange={() => set('audience', a.value)}
          />
        ))}
      </ChoiceGroup>

      <ChoiceGroup legend="How would you like to be taught?" columns={3} error={err('mode')}>
        {MODES.map((m) => (
          <RadioCard
            key={m.value}
            name="mode"
            value={m.value}
            label={m.label}
            hint={m.hint}
            checked={v.mode === m.value}
            onChange={() => set('mode', m.value)}
          />
        ))}
      </ChoiceGroup>

      {/* Only asked when it can matter. An online-only request does not need a
          city, and asking anyway is a field people abandon forms over. */}
      {v.mode !== 'online' && (
        <div className="flex flex-col gap-2">
          <Label className="text-lg" htmlFor="req-city">
            Which city?
          </Label>
          <Select
            className="h-14"
            id="req-city"
            value={v.cityId}
            onChange={(e) => set('cityId', e.target.value)}
            aria-invalid={err('cityId') ? true : undefined}
          >
            <option value="">Choose a city</option>
            {[...byState.entries()].map(([stateName, list]) => (
              <optgroup key={stateName} label={stateName}>
                {list.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
          {err('cityId') && (
            <p role="alert" className="text-base text-[var(--danger-text)]">
              {err('cityId')}
            </p>
          )}
        </div>
      )}

      <fieldset className="flex flex-col gap-3">
        <legend className="text-base font-medium">When suits you?</legend>
        <p className="-mt-1 text-base text-muted-foreground">
          Leave all four unticked if you are flexible — you will be shown to more teachers, not
          fewer.
        </p>
        <div className="flex flex-wrap gap-2">
          {TIMES_OF_DAY.map((t) => (
            <ChipToggle
              key={t.value}
              name="times"
              value={t.value}
              label={t.label}
              checked={v.times.includes(t.value)}
              onChange={() => set('times', toggle(v.times, t.value))}
            />
          ))}
        </div>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label className="text-lg" htmlFor="req-count">
            How many students?
          </Label>
          <Input
            className="h-14"
            id="req-count"
            type="number"
            inputMode="numeric"
            min={1}
            max={500}
            value={v.learnerCount}
            placeholder="2"
            onChange={(e) => set('learnerCount', e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label className="text-lg" htmlFor="req-learner-gender">
            Who will be taught?
          </Label>
          <Select
            className="h-14"
            id="req-learner-gender"
            value={v.learnerGender}
            onChange={(e) =>
              set('learnerGender', e.target.value as RequestFormValues['learnerGender'])
            }
          >
            <option value="">Prefer not to say</option>
            <option value="male">Boys / men</option>
            <option value="female">Girls / women</option>
            <option value="both">Mixed</option>
          </Select>
          <p className="text-base text-muted-foreground">
            Used to match you with teachers who teach that group.
          </p>
        </div>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-base font-medium">Your budget</legend>
        <p className="-mt-1 text-base text-muted-foreground">
          Optional, and worth filling in: a request with no figure gets far fewer replies.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="req-budget-min" className="text-base text-muted-foreground">
              From (₹)
            </Label>
            <Input
              className="h-14"
              id="req-budget-min"
              type="number"
              inputMode="numeric"
              min={0}
              value={v.budgetMin}
              placeholder="3000"
              onChange={(e) => set('budgetMin', e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="req-budget-max" className="text-base text-muted-foreground">
              To (₹)
            </Label>
            <Input
              className="h-14"
              id="req-budget-max"
              type="number"
              inputMode="numeric"
              min={0}
              value={v.budgetMax}
              placeholder="5000"
              onChange={(e) => set('budgetMax', e.target.value)}
              aria-invalid={err('budgetMax') ? true : undefined}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="req-budget-period" className="text-base text-muted-foreground">
              Period
            </Label>
            <Select
              className="h-14"
              id="req-budget-period"
              value={v.budgetPeriod}
              onChange={(e) =>
                set('budgetPeriod', e.target.value as RequestFormValues['budgetPeriod'])
              }
            >
              {PERIODS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {err('budgetMax') && (
          <p role="alert" className="text-base text-[var(--danger-text)]">
            {err('budgetMax')}
          </p>
        )}
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label className="text-lg" htmlFor="req-notes">
          Anything else?
        </Label>
        <Textarea
          id="req-notes"
          value={v.notes}
          maxLength={2000}
          placeholder="My son is eight and has finished Qaida. We would like to start Hifz slowly."
          onChange={(e) => set('notes', e.target.value)}
        />
        {/*
          Said before they type it, not after we silently remove it. The
          redaction is a BEFORE INSERT trigger (migration 0032), so a number
          typed here never reaches storage — but a person who pasted their
          number and saw it vanish without explanation would reasonably think
          the site was broken.

          Addresses are named separately because they are *not* removed:
          `redact_contact_details()` catches numbers, emails, links and handles,
          and nothing pattern-shaped can find "12 MG Road" without also mangling
          ordinary sentences. This line used to promise otherwise.
        */}
        <p className="text-base text-muted-foreground">
          Every teacher on the board can read this. Phone numbers, emails and links are removed
          automatically — but please leave out your address yourself, as we cannot detect it.
          Teachers reply through Noor, and you choose who to share details with.
        </p>
      </div>

      {error && (
        <p role="alert" className="text-base text-[var(--danger-text)]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {pending ? 'Posting…' : submitLabel}
        </Button>
        <p className="text-base text-muted-foreground">
          Teachers see your city, not your address. Never your number.
        </p>
      </div>
    </form>
  );
}
