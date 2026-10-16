'use client';

import { X } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';

import { Badge } from '@/shared/ui/badge';
import { CheckboxCard, ChoiceGroup } from '@/shared/ui/choice-group';
import { FieldGroup, FieldHint, Input, Label, Select } from '@/shared/ui/field';
import { saveExpertiseStep } from '../../actions';
import type { ScholarDraft } from '../../queries';
import { FormSection, StepFrame } from '../step-frame';
import { useStepSave } from '../use-step-save';

const MADHHABS = [
  { value: '', label: 'Prefer not to say' },
  { value: 'hanafi', label: 'Hanafi' },
  { value: 'shafii', label: 'Shafi‘i' },
  { value: 'maliki', label: 'Maliki' },
  { value: 'hanbali', label: 'Hanbali' },
  { value: 'jafari', label: 'Ja‘fari' },
  { value: 'other', label: 'Other' },
];

export function ExpertiseStep({
  draft,
  languages,
}: {
  draft: ScholarDraft;
  languages: { code: string; name: string }[];
}) {
  const [selected, setSelected] = useState<string[]>(draft.languages);
  const [tags, setTags] = useState<string[]>(draft.specializations);
  const [tagDraft, setTagDraft] = useState('');
  const [maslak, setMaslak] = useState(draft.maslak ?? '');
  const [madhhab, setMadhhab] = useState(draft.madhhab ?? '');

  const { state, error, autosave, saveNow } = useStepSave(saveExpertiseStep);

  const payload = (
    over?: Partial<{ selected: string[]; tags: string[]; maslak: string; madhhab: string }>,
  ) => ({
    languages: over?.selected ?? selected,
    specializations: over?.tags ?? tags,
    maslak: (over?.maslak ?? maslak) || null,
    madhhab: ((over?.madhhab ?? madhhab) || null) as ScholarDraft['madhhab'],
  });

  const addTag = () => {
    const value = tagDraft.trim();
    if (!value || tags.includes(value) || tags.length >= 12) {
      setTagDraft('');
      return;
    }
    const next = [...tags, value];
    setTags(next);
    setTagDraft('');
    autosave(payload({ tags: next }));
  };

  const onTagKey = (e: KeyboardEvent<HTMLInputElement>) => {
    // Enter and comma both commit. Enter alone would submit the surrounding
    // form on some browsers, so it is intercepted.
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag();
    }
    if (e.key === 'Backspace' && !tagDraft && tags.length > 0) {
      const next = tags.slice(0, -1);
      setTags(next);
      autosave(payload({ tags: next }));
    }
  };

  return (
    <StepFrame
      step="expertise"
      state={state}
      error={error}
      onContinue={() => void saveNow(payload(), '/onboarding/scholar/services')}
    >
      <ChoiceGroup legend="Languages you teach in" columns={3}>
        {languages.map((l) => {
          const checked = selected.includes(l.code);
          return (
            <CheckboxCard
              key={l.code}
              name="languages"
              value={l.code}
              label={l.name}
              checked={checked}
              onChange={() => {
                const next = checked ? selected.filter((c) => c !== l.code) : [...selected, l.code];
                setSelected(next);
                autosave(payload({ selected: next }));
              }}
            />
          );
        })}
      </ChoiceGroup>

      <FormSection
        title="Specialisations"
        description="Anything you want to be found for — “children’s hifz”, “tajwid for adults”, “inheritance”."
      >
        <FieldGroup>
          <Label htmlFor="tags">Add a specialisation</Label>
          {tags.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {tags.map((tag) => (
                <li key={tag}>
                  <button
                    type="button"
                    onClick={() => {
                      const next = tags.filter((t) => t !== tag);
                      setTags(next);
                      autosave(payload({ tags: next }));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-primary-subtle py-1.5 ps-3.5 pe-2.5 text-sm font-medium text-primary-subtle-foreground ring-1 ring-primary/20 transition-colors ring-inset hover:ring-primary/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                  >
                    {tag}
                    <X className="size-3.5" aria-hidden="true" />
                    <span className="sr-only">Remove {tag}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Input
            id="tags"
            value={tagDraft}
            onChange={(e) => setTagDraft(e.target.value)}
            onKeyDown={onTagKey}
            onBlur={addTag}
            placeholder="Type and press Enter"
            disabled={tags.length >= 12}
            aria-describedby="tags-hint"
          />
          <FieldHint id="tags-hint" data-tabular>
            Up to 12. Press Enter or a comma after each one — {tags.length} of 12 used.
          </FieldHint>
        </FieldGroup>
      </FormSection>

      <section className="flex flex-col gap-4 rounded-xl border border-border bg-surface-sunken p-5 sm:p-6">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg leading-tight tracking-[-0.01em]">
              Maslak and madhhab
            </h2>
            <Badge size="sm">Optional</Badge>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Some communities look for a scholar who follows what they follow. Noor takes no
            position: these fields only ever filter, and are deliberately excluded from how results
            are ordered.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FieldGroup>
            <Label htmlFor="maslak">Maslak</Label>
            <Input
              id="maslak"
              value={maslak}
              onChange={(e) => {
                setMaslak(e.target.value);
                autosave(payload({ maslak: e.target.value }));
              }}
              placeholder="e.g. Deobandi, Barelvi"
            />
          </FieldGroup>
          <FieldGroup>
            <Label htmlFor="madhhab">Fiqh madhhab</Label>
            <Select
              id="madhhab"
              value={madhhab}
              onChange={(e) => {
                setMadhhab(e.target.value);
                autosave(payload({ madhhab: e.target.value }));
              }}
            >
              {MADHHABS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </FieldGroup>
        </div>
      </section>
    </StepFrame>
  );
}
