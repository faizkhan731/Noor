'use client';

import { useState } from 'react';

import { cn } from '@/lib/utils/cn';
import { FieldError, FieldGroup, FieldHint, Input, Label, Textarea } from '@/shared/ui/field';
import { saveBioStep } from '../../actions';
import type { ScholarDraft } from '../../queries';
import { FormSection, StepFrame } from '../step-frame';
import { useStepSave } from '../use-step-save';

/** The score rewards a bio of at least this length, so the UI says so plainly. */
const BIO_TARGET = 200;

export function BioStep({ draft }: { draft: ScholarDraft }) {
  const [headline, setHeadline] = useState(draft.headline ?? '');
  const [bio, setBio] = useState(draft.bio ?? '');
  const [video, setVideo] = useState(draft.videoIntroUrl ?? '');

  const { state, error, fieldErrors, autosave, saveNow } = useStepSave(saveBioStep);

  const payload = (over: Partial<{ headline: string; bio: string; video: string }> = {}) => ({
    headline: (over.headline ?? headline) || null,
    bio: (over.bio ?? bio) || null,
    videoIntroUrl: (over.video ?? video) || null,
  });

  const bioLength = bio.trim().length;

  return (
    <StepFrame
      step="bio"
      state={state}
      error={error}
      onContinue={() => void saveNow(payload(), '/onboarding/scholar/review')}
      continueLabel="Save and review"
    >
      <FieldGroup>
        <Label htmlFor="headline">One line about you</Label>
        <Input
          id="headline"
          value={headline}
          maxLength={140}
          aria-describedby="headline-hint"
          onChange={(e) => {
            setHeadline(e.target.value);
            autosave(payload({ headline: e.target.value }));
          }}
          placeholder="Hifz revision and Tarawih imamat, eight years across Uttar Pradesh"
        />
        <div className="flex items-start justify-between gap-4">
          <FieldHint id="headline-hint">
            The first thing anyone reads. Say what you do and where.
          </FieldHint>
          <span className="shrink-0 text-xs text-muted-foreground" data-tabular>
            {headline.length}/140
          </span>
        </div>
      </FieldGroup>

      <FieldGroup>
        <Label htmlFor="bio">Your story</Label>
        <Textarea
          id="bio"
          value={bio}
          maxLength={4000}
          rows={10}
          aria-describedby="bio-hint bio-count"
          onChange={(e) => {
            setBio(e.target.value);
            autosave(payload({ bio: e.target.value }));
          }}
          placeholder="Where you studied, how you teach, and who you work best with. Writing as you would speak to a family is better than writing a CV."
        />
        {/* The bar is decorative; the count beside it says the same in words. */}
        <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-surface-sunken">
          <div
            className={cn(
              'h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none',
              bioLength >= BIO_TARGET ? 'bg-[var(--color-success)]' : 'bg-primary',
            )}
            style={{ width: `${Math.min(100, (bioLength / BIO_TARGET) * 100)}%` }}
          />
        </div>
        <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <FieldHint id="bio-hint">
            Families read this closely. Plain and honest beats formal.
          </FieldHint>
          <span
            id="bio-count"
            className={cn(
              'shrink-0 text-xs',
              bioLength >= BIO_TARGET ? 'text-[var(--success-text)]' : 'text-muted-foreground',
            )}
            data-tabular
          >
            {bioLength < BIO_TARGET
              ? `${BIO_TARGET - bioLength} more characters for a complete profile`
              : `${bioLength} characters`}
          </span>
        </div>
      </FieldGroup>

      <FormSection
        title="Video introduction"
        description="Optional. Even a plain one-minute phone recording helps families decide."
      >
        <FieldGroup>
          <Label htmlFor="video">Video introduction (optional)</Label>
          <Input
            id="video"
            type="url"
            inputMode="url"
            value={video}
            aria-invalid={fieldErrors.videoIntroUrl ? true : undefined}
            aria-describedby={fieldErrors.videoIntroUrl ? 'video-hint video-error' : 'video-hint'}
            onChange={(e) => {
              setVideo(e.target.value);
              autosave(payload({ video: e.target.value }));
            }}
            placeholder="https://…"
          />
          <FieldHint id="video-hint">A YouTube or Vimeo link.</FieldHint>
          {fieldErrors.videoIntroUrl && (
            <FieldError id="video-error">{fieldErrors.videoIntroUrl[0]}</FieldError>
          )}
        </FieldGroup>
      </FormSection>
    </StepFrame>
  );
}
