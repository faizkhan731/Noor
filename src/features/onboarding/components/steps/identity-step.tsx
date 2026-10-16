'use client';

import { useState } from 'react';

import { saveIdentityStep } from '../../actions';
import type { ScholarDraft } from '../../queries';
import { AvatarUploader } from '../avatar-uploader';
import { FormSection, StepFrame } from '../step-frame';
import { useStepSave } from '../use-step-save';
import { LockKeyhole } from 'lucide-react';

import {
  FieldError,
  FieldGroup,
  FieldHint,
  Input,
  Label,
  Select,
  Textarea,
} from '@/shared/ui/field';

type MaritalStatus = 'single' | 'married' | 'divorced' | 'widowed';

/** Mirrors `public.marital_status_t`. Order is the order shown in the field. */
const MARITAL_STATUSES: ReadonlyArray<{ value: MaritalStatus; label: string }> = [
  { value: 'single', label: 'Single' },
  { value: 'married', label: 'Married' },
  { value: 'divorced', label: 'Divorced' },
  { value: 'widowed', label: 'Widowed' },
];

export function IdentityStep({ userId, draft }: { userId: string; draft: ScholarDraft }) {
  const [fullName, setFullName] = useState(draft.fullName);
  const [gender, setGender] = useState<string>(draft.gender ?? '');
  const [maritalStatus, setMaritalStatus] = useState<string>(draft.maritalStatus ?? '');
  const [dateOfBirth, setDateOfBirth] = useState(draft.dateOfBirth ?? '');
  const [phone, setPhone] = useState(draft.phone ?? '');
  const [addressLine, setAddressLine] = useState(draft.addressLine ?? '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(draft.avatarUrl);

  const { state, error, fieldErrors, autosave, saveNow } = useStepSave(saveIdentityStep);

  const payload = () => ({
    fullName,
    phone: phone.trim() || null,
    addressLine: addressLine.trim() || null,
    gender: (gender || null) as 'male' | 'female' | null,
    maritalStatus: (maritalStatus || null) as MaritalStatus | null,
    dateOfBirth: dateOfBirth || null,
    avatarUrl,
  });

  /** Whole years, from the date they gave. Displayed, never stored — a stored
   *  age is wrong by up to a year the day after it is written. */
  const age = (() => {
    if (!dateOfBirth) return null;
    const dob = new Date(dateOfBirth);
    if (Number.isNaN(dob.getTime())) return null;
    const now = new Date();
    let years = now.getFullYear() - dob.getFullYear();
    const monthDelta = now.getMonth() - dob.getMonth();
    if (monthDelta < 0 || (monthDelta === 0 && now.getDate() < dob.getDate())) years -= 1;
    return years >= 0 && years < 130 ? years : null;
  })();

  return (
    <StepFrame
      step="identity"
      state={state}
      error={error}
      onContinue={() => void saveNow(payload(), '/onboarding/scholar/credentials')}
    >
      <AvatarUploader
        userId={userId}
        name={fullName}
        value={avatarUrl}
        onChange={(url) => {
          setAvatarUrl(url);
          // Saved immediately rather than debounced: the upload already
          // happened, and leaving the row unsaved would orphan the file.
          void saveNow({ ...payload(), avatarUrl: url });
        }}
      />

      <FormSection
        title="The basics"
        description="What families see first on your card and your profile."
      >
        <FieldGroup>
          <Label htmlFor="fullName">Your name</Label>
          <Input
            id="fullName"
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              autosave({ ...payload(), fullName: e.target.value });
            }}
            autoComplete="name"
            required
            aria-invalid={fieldErrors.fullName ? true : undefined}
            aria-describedby={fieldErrors.fullName ? 'fullName-error' : 'fullName-hint'}
          />
          {fieldErrors.fullName ? (
            <FieldError id="fullName-error">{fieldErrors.fullName[0]}</FieldError>
          ) : (
            <FieldHint id="fullName-hint">
              Include the title people know you by — Hafiz, Qari, Mufti and so on.
            </FieldHint>
          )}
        </FieldGroup>

        <div className="grid gap-5 sm:grid-cols-2">
          <FieldGroup>
            <Label htmlFor="gender">Gender</Label>
            <Select
              id="gender"
              value={gender}
              aria-describedby="gender-hint"
              onChange={(e) => {
                setGender(e.target.value);
                autosave({
                  ...payload(),
                  gender: (e.target.value || null) as 'male' | 'female' | null,
                });
              }}
            >
              <option value="">Prefer not to say</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </Select>
            <FieldHint id="gender-hint">
              Shown to families who need a teacher of a particular gender for their children.
            </FieldHint>
          </FieldGroup>

          <FieldGroup>
            <Label htmlFor="maritalStatus">Marital status</Label>
            <Select
              id="maritalStatus"
              value={maritalStatus}
              aria-describedby="maritalStatus-hint"
              onChange={(e) => {
                setMaritalStatus(e.target.value);
                autosave({
                  ...payload(),
                  maritalStatus: (e.target.value || null) as MaritalStatus | null,
                });
              }}
            >
              {/* First and pre-selected, so declining is the default rather than a
                  choice the scholar has to find. `null` publishes nothing at all —
                  it is not rendered as "Single". */}
              <option value="">Prefer not to say</option>
              {MARITAL_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
            <FieldHint id="maritalStatus-hint">
              Shown on your public profile. Families often ask, and leaving it blank is fine —
              nothing is displayed.
            </FieldHint>
          </FieldGroup>

          <FieldGroup>
            <Label htmlFor="dob">Date of birth</Label>
            <Input
              id="dob"
              type="date"
              value={dateOfBirth}
              aria-invalid={fieldErrors.dateOfBirth ? true : undefined}
              aria-describedby={fieldErrors.dateOfBirth ? 'dob-hint dob-error' : 'dob-hint'}
              onChange={(e) => {
                setDateOfBirth(e.target.value);
                autosave({ ...payload(), dateOfBirth: e.target.value || null });
              }}
            />
            <FieldHint id="dob-hint">
              Never shown publicly. Used only to confirm you are old enough to list.
              {age !== null && <> You are {age}.</>}
            </FieldHint>
            {fieldErrors.dateOfBirth && (
              <FieldError id="dob-error">{fieldErrors.dateOfBirth[0]}</FieldError>
            )}
          </FieldGroup>
        </div>
      </FormSection>

      {/*
        The private block.

        Both fields are written to `profiles`, which only the account holder and
        Noor's staff can read, and
        neither appears in the return type of `search_scholars()` or
        `scholar_public_profile()` — that placement is what keeps them private,
        not this heading (migration 0033). The heading is here so the scholar
        can see the same guarantee we are relying on.
      */}
      <section className="flex flex-col gap-5 rounded-xl border border-border bg-surface-sunken p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface text-primary ring-1 ring-border ring-inset"
          >
            <LockKeyhole className="size-4" />
          </span>
          <div>
            <h2 className="font-display text-lg leading-tight tracking-[-0.01em]">
              Private details
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Only Noor can see these. They are never on your public profile, never in search
              results and never sent to a family — not even after a booking is accepted, unless you
              share them yourself.
            </p>
          </div>
        </div>

        <FieldGroup>
          <Label htmlFor="phone">Mobile number</Label>
          <Input
            id="phone"
            type="tel"
            value={phone}
            maxLength={32}
            autoComplete="tel"
            placeholder="+91 98200 44556"
            aria-invalid={fieldErrors.phone ? true : undefined}
            aria-describedby={fieldErrors.phone ? 'phone-error' : undefined}
            onChange={(e) => {
              setPhone(e.target.value);
              autosave({ ...payload(), phone: e.target.value.trim() || null });
            }}
          />
          {fieldErrors.phone && <FieldError id="phone-error">{fieldErrors.phone[0]}</FieldError>}
        </FieldGroup>

        <FieldGroup>
          <Label htmlFor="address">Current address</Label>
          <Textarea
            id="address"
            value={addressLine}
            maxLength={300}
            rows={2}
            className="min-h-20"
            autoComplete="street-address"
            aria-describedby="address-hint"
            onChange={(e) => {
              setAddressLine(e.target.value);
              autosave({ ...payload(), addressLine: e.target.value.trim() || null });
            }}
          />
          <FieldHint id="address-hint">
            Used for verification and for matching you to work nearby. Families see your city only.
          </FieldHint>
        </FieldGroup>
      </section>
    </StepFrame>
  );
}
