'use client';

import { useState } from 'react';

import { MapPin, Plane, Video } from 'lucide-react';

import { CheckboxCard, ChoiceGroup } from '@/shared/ui/choice-group';
import { FieldError, FieldGroup, FieldHint, Input, Label, Select } from '@/shared/ui/field';
import { saveLocationStep } from '../../actions';
import type { ScholarDraft } from '../../queries';
import { FormSection, StepFrame } from '../step-frame';
import { useStepSave } from '../use-step-save';

const PERIODS = [
  { value: 'month', label: 'per month' },
  { value: 'hour', label: 'per hour' },
  { value: 'session', label: 'per session' },
  { value: 'day', label: 'per day' },
  { value: 'event', label: 'per event' },
] as const;

export function LocationStep({
  draft,
  cities,
}: {
  draft: ScholarDraft;
  cities: { id: number; name: string; stateName: string }[];
}) {
  const [cityId, setCityId] = useState(draft.cityId?.toString() ?? '');
  const [canRelocate, setCanRelocate] = useState(draft.canRelocate);
  const [online, setOnline] = useState(draft.teachesOnline);
  const [offline, setOffline] = useState(draft.teachesOffline);
  const [radius, setRadius] = useState(draft.travelRadiusKm?.toString() ?? '');
  const [teaches, setTeaches] = useState(draft.teachesGender);
  const [salaryMin, setSalaryMin] = useState(draft.salaryMin?.toString() ?? '');
  const [salaryMax, setSalaryMax] = useState(draft.salaryMax?.toString() ?? '');
  const [period, setPeriod] = useState(draft.salaryPeriod);

  const { state, error, fieldErrors, autosave, saveNow } = useStepSave(saveLocationStep);

  const build = (over: Partial<Record<string, unknown>> = {}) => ({
    cityId: (over.cityId ?? cityId) === '' ? null : Number(over.cityId ?? cityId),
    canRelocate: (over.canRelocate as boolean) ?? canRelocate,
    teachesOnline: (over.teachesOnline as boolean) ?? online,
    teachesOffline: (over.teachesOffline as boolean) ?? offline,
    travelRadiusKm: (over.radius ?? radius) === '' ? null : Number(over.radius ?? radius),
    teachesGender: (over.teaches as ScholarDraft['teachesGender']) ?? teaches,
    salaryMin: (over.salaryMin ?? salaryMin) === '' ? null : Number(over.salaryMin ?? salaryMin),
    salaryMax: (over.salaryMax ?? salaryMax) === '' ? null : Number(over.salaryMax ?? salaryMax),
    salaryPeriod: (over.period as ScholarDraft['salaryPeriod']) ?? period,
  });

  // Cities are grouped by state: a flat list of several hundred names is
  // unusable, and duplicated city names across states are ambiguous without it.
  const byState = cities.reduce<Map<string, typeof cities>>((acc, c) => {
    acc.set(c.stateName, [...(acc.get(c.stateName) ?? []), c]);
    return acc;
  }, new Map());

  return (
    <StepFrame
      step="location"
      state={state}
      error={error}
      onContinue={() => void saveNow(build(), '/onboarding/scholar/availability')}
    >
      <FieldGroup>
        <Label htmlFor="city">Your city</Label>
        <Select
          id="city"
          value={cityId}
          aria-describedby="city-hint"
          onChange={(e) => {
            setCityId(e.target.value);
            autosave(build({ cityId: e.target.value }));
          }}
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
        <FieldHint id="city-hint">
          Not listed? Choose the nearest and tell us — we add cities as scholars join.
        </FieldHint>
      </FieldGroup>

      <FormSection
        title="Format and audience"
        description="How you are willing to work, and who you teach."
      >
        <ChoiceGroup legend="How you teach" error={fieldErrors.teachesOnline?.[0]} columns={3}>
          <CheckboxCard
            name="teaches"
            value="online"
            label="Online"
            hint="Video lessons, anywhere"
            icon={<Video className="size-4 text-primary" aria-hidden="true" />}
            checked={online}
            onChange={(checked) => {
              setOnline(checked);
              autosave(build({ teachesOnline: checked }));
            }}
          />
          <CheckboxCard
            name="teaches"
            value="offline"
            label="In person"
            hint="In your city, within your travel distance"
            icon={<MapPin className="size-4 text-primary" aria-hidden="true" />}
            checked={offline}
            onChange={(checked) => {
              setOffline(checked);
              autosave(build({ teachesOffline: checked }));
            }}
          />
          <CheckboxCard
            name="relocate"
            value="yes"
            label="Open to relocating for the right role"
            icon={<Plane className="size-4 text-primary" aria-hidden="true" />}
            checked={canRelocate}
            onChange={(checked) => {
              setCanRelocate(checked);
              autosave(build({ canRelocate: checked }));
            }}
          />
        </ChoiceGroup>

        {offline && (
          <FieldGroup className="max-w-xs">
            <Label htmlFor="radius">How far will you travel? (km)</Label>
            <Input
              id="radius"
              type="number"
              min={0}
              max={2000}
              value={radius}
              onChange={(e) => {
                setRadius(e.target.value);
                autosave(build({ radius: e.target.value }));
              }}
            />
          </FieldGroup>
        )}

        <FieldGroup>
          <Label htmlFor="teaches">Who you teach</Label>
          <Select
            id="teaches"
            value={teaches}
            aria-describedby="teaches-hint"
            onChange={(e) => {
              setTeaches(e.target.value as ScholarDraft['teachesGender']);
              autosave(build({ teaches: e.target.value }));
            }}
          >
            <option value="both">Anyone</option>
            <option value="female">Girls and women only</option>
            <option value="male">Boys and men only</option>
          </Select>
          <FieldHint id="teaches-hint">
            One of the most-used filters on Noor. Families looking for a teacher for their daughters
            rely on this being accurate.
          </FieldHint>
        </FieldGroup>
      </FormSection>

      <FormSection
        title="Overall rate"
        description="A guide figure shown on your card. Per-service rates come from the previous step."
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">Overall rate</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              type="number"
              min={0}
              placeholder="From ₹"
              aria-label="Minimum rate"
              value={salaryMin}
              onChange={(e) => {
                setSalaryMin(e.target.value);
                autosave(build({ salaryMin: e.target.value }));
              }}
            />
            <Input
              type="number"
              min={0}
              placeholder="To ₹"
              aria-label="Maximum rate"
              aria-invalid={fieldErrors.salaryMax ? true : undefined}
              aria-describedby={fieldErrors.salaryMax ? 'salary-error' : undefined}
              value={salaryMax}
              onChange={(e) => {
                setSalaryMax(e.target.value);
                autosave(build({ salaryMax: e.target.value }));
              }}
            />
            <Select
              aria-label="Rate period"
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value as ScholarDraft['salaryPeriod']);
                autosave(build({ period: e.target.value }));
              }}
            >
              {PERIODS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          </div>
          {fieldErrors.salaryMax && (
            <FieldError id="salary-error">{fieldErrors.salaryMax[0]}</FieldError>
          )}
        </fieldset>
      </FormSection>
    </StepFrame>
  );
}
