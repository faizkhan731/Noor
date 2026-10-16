'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { SCHOLAR_TITLES, type ScholarTitle } from '@/config/site';
import { Button } from '@/shared/ui/button';
import { CheckboxCard, ChoiceGroup } from '@/shared/ui/choice-group';
import { FieldGroup, Input, Label, Select } from '@/shared/ui/field';
import { saveCredentialsStep } from '../../actions';
import type { ScholarDraft } from '../../queries';
import { FormSection, StepFrame } from '../step-frame';
import { useStepSave } from '../use-step-save';

type Institution = ScholarDraft['institutions'][number];

const KINDS = [
  { value: '', label: 'Type of study' },
  { value: 'hifz', label: 'Hifz' },
  { value: 'alimiyat', label: 'Alimiyat' },
  { value: 'ifta', label: 'Ifta' },
  { value: 'qirat', label: 'Qira’at' },
  { value: 'degree', label: 'University degree' },
];

const blank: Institution = {
  institutionName: '',
  kind: null,
  credential: null,
  fromYear: null,
  toYear: null,
};

export function CredentialsStep({ draft }: { draft: ScholarDraft }) {
  const [titles, setTitles] = useState<ScholarTitle[]>(draft.titles);
  const [years, setYears] = useState(draft.yearsExperience?.toString() ?? '');
  const [qualification, setQualification] = useState(draft.highestQualification ?? '');
  const [institutions, setInstitutions] = useState<Institution[]>(
    draft.institutions.length > 0 ? draft.institutions : [blank],
  );

  const { state, error, autosave, saveNow } = useStepSave(saveCredentialsStep);

  const payload = (over?: {
    titles?: ScholarTitle[];
    years?: string;
    qualification?: string;
    institutions?: Institution[];
  }) => ({
    titles: over?.titles ?? titles,
    yearsExperience: (over?.years ?? years) === '' ? null : Number(over?.years ?? years),
    highestQualification: (over?.qualification ?? qualification).trim() || null,
    // Blank rows are dropped rather than rejected — an empty row the scholar
    // added and never filled should not block the step.
    institutions: (over?.institutions ?? institutions)
      .filter((i) => i.institutionName.trim().length >= 2)
      .map((i) => ({
        institutionName: i.institutionName.trim(),
        kind: i.kind,
        credential: i.credential,
        fromYear: i.fromYear,
        toYear: i.toYear,
      })),
  });

  const patchInstitution = (index: number, patch: Partial<Institution>) => {
    const next = institutions.map((inst, i) => (i === index ? { ...inst, ...patch } : inst));
    setInstitutions(next);
    autosave(payload({ institutions: next }));
  };

  return (
    <StepFrame
      step="credentials"
      state={state}
      error={error}
      onContinue={() => void saveNow(payload(), '/onboarding/scholar/expertise')}
    >
      <ChoiceGroup
        legend="Which of these apply to you?"
        hint="Choose every one that fits. Most scholars hold more than one."
      >
        {SCHOLAR_TITLES.map((t) => {
          const checked = titles.includes(t.value);
          return (
            <CheckboxCard
              key={t.value}
              name="titles"
              value={t.value}
              label={t.label}
              hint={t.description}
              checked={checked}
              onChange={() => {
                const next = checked ? titles.filter((v) => v !== t.value) : [...titles, t.value];
                setTitles(next);
                autosave(payload({ titles: next }));
              }}
            />
          );
        })}
      </ChoiceGroup>

      <FormSection
        title="Experience"
        description="How long you have taught, and your highest qualification."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <FieldGroup>
            <Label htmlFor="years">Years of experience</Label>
            <Input
              id="years"
              type="number"
              min={0}
              max={80}
              value={years}
              onChange={(e) => {
                setYears(e.target.value);
                autosave(payload({ years: e.target.value }));
              }}
            />
          </FieldGroup>

          <FieldGroup>
            <Label htmlFor="qualification">Highest Islamic qualification</Label>
            {/*
              Free text, not a dropdown. "Fazilat with takhassus in hadith" and
              "Alimiyat, Darul Uloom Deoband" are both real answers, and an enum
              would force everyone whose path did not fit into the nearest wrong
              box — which is the opposite of what a credentials field is for.
            */}
            <Input
              id="qualification"
              value={qualification}
              maxLength={160}
              placeholder="Alimiyat · Fazilat · Takhassus fil Ifta"
              onChange={(e) => {
                setQualification(e.target.value);
                autosave(payload({ qualification: e.target.value }));
              }}
            />
          </FieldGroup>
        </div>
      </FormSection>

      <FormSection
        title="Where you studied"
        description="If your madrasa is not well known, enter it anyway — we verify the certificate directly."
      >
        <ol className="flex flex-col gap-3">
          {institutions.map((inst, i) => (
            <li
              key={i}
              className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-xs sm:p-5"
            >
              <div className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="mt-2.5 grid size-7 shrink-0 place-items-center rounded-full bg-primary-subtle text-xs font-semibold text-primary-subtle-foreground"
                  data-tabular
                >
                  {i + 1}
                </span>
                <div className="flex flex-1 flex-col gap-2">
                  <Label htmlFor={`inst-${i}`} className="sr-only">
                    Institution name
                  </Label>
                  <Input
                    id={`inst-${i}`}
                    placeholder="Institution name"
                    value={inst.institutionName}
                    onChange={(e) => patchInstitution(i, { institutionName: e.target.value })}
                  />
                </div>
                {institutions.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Remove this institution"
                    onClick={() => {
                      const next = institutions.filter((_, x) => x !== i);
                      setInstitutions(next);
                      autosave(payload({ institutions: next }));
                    }}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2 sm:ps-10">
                <Select
                  aria-label="Type of study"
                  value={inst.kind ?? ''}
                  onChange={(e) => patchInstitution(i, { kind: e.target.value || null })}
                  className="h-11 text-sm"
                >
                  {KINDS.map((k) => (
                    <option key={k.value} value={k.value}>
                      {k.label}
                    </option>
                  ))}
                </Select>
                <Input
                  placeholder="Certificate (optional)"
                  aria-label="Certificate (optional)"
                  value={inst.credential ?? ''}
                  onChange={(e) => patchInstitution(i, { credential: e.target.value || null })}
                  className="h-11 text-sm"
                />
                <Input
                  type="number"
                  placeholder="From year"
                  aria-label="From year"
                  min={1900}
                  max={2200}
                  value={inst.fromYear ?? ''}
                  onChange={(e) =>
                    patchInstitution(i, {
                      fromYear: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="h-11 text-sm"
                />
                <Input
                  type="number"
                  placeholder="To year"
                  aria-label="To year"
                  min={1900}
                  max={2200}
                  value={inst.toYear ?? ''}
                  onChange={(e) =>
                    patchInstitution(i, { toYear: e.target.value ? Number(e.target.value) : null })
                  }
                  className="h-11 text-sm"
                />
              </div>
            </li>
          ))}
        </ol>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => setInstitutions([...institutions, { ...blank }])}
        >
          <Plus aria-hidden="true" />
          Add another
        </Button>
      </FormSection>
    </StepFrame>
  );
}
