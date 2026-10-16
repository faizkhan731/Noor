'use client';

import { useState, useTransition } from 'react';
import { AlertCircle, ArrowRight, Loader2, LockKeyhole } from 'lucide-react';
import { toast } from 'sonner';

import { useResilientRouter } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { FieldError, FieldGroup, FieldHint, Input, Label, Select } from '@/shared/ui/field';

import { saveSeekerProfile } from '../actions';
import { AvatarUploader } from './avatar-uploader';

/**
 * The seeker's whole registration, on one screen.
 *
 * Four fields, one of them optional and one of them a photo. This is
 * deliberately the shortest form in the product: the seeker is the side of the
 * marketplace that can walk away and use a WhatsApp group instead, so anything
 * we ask has to earn its place by making a match more likely.
 *
 * Email is not here — the account was created with it, and re-typing a verified
 * address is a field that can only introduce a mistake. State and country are
 * not here either: they are derived from the city server-side, because three
 * location fields that can disagree is how you get a teacher in
 * "Lucknow, Kerala".
 */
export function SeekerForm({
  userId,
  cities,
  initial,
}: {
  userId: string;
  cities: { id: number; name: string; stateName: string }[];
  initial: {
    fullName: string;
    phone: string | null;
    cityId: number | null;
    avatarUrl: string | null;
  };
}) {
  // Guarded push — see `shared/navigation/resilient-router.ts`.
  const router = useResilientRouter();
  const [fullName, setFullName] = useState(initial.fullName);
  const [phone, setPhone] = useState(initial.phone ?? '');
  const [cityId, setCityId] = useState(initial.cityId?.toString() ?? '');
  const [avatarUrl, setAvatarUrl] = useState(initial.avatarUrl);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const byState = cities.reduce<Map<string, typeof cities>>((acc, c) => {
    acc.set(c.stateName, [...(acc.get(c.stateName) ?? []), c]);
    return acc;
  }, new Map());

  const submit = () => {
    setError(null);
    setFieldErrors({});
    startTransition(async () => {
      const result = await saveSeekerProfile({
        fullName,
        phone: phone.trim() === '' ? null : phone,
        cityId: cityId === '' ? null : Number(cityId),
        avatarUrl,
      });

      if (!result.ok) {
        setError(result.error.message);
        setFieldErrors(result.error.fields ?? {});
        toast.error(result.error.message);
        return;
      }

      // No refresh: it would cancel this navigation. See request-form.tsx.
      router.push('/onboarding/seeker/request');
    });
  };

  return (
    <form
      className="flex flex-col gap-7"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <AvatarUploader userId={userId} name={fullName} value={avatarUrl} onChange={setAvatarUrl} />

      <FieldGroup>
        <Label htmlFor="seeker-name">Your name</Label>
        <Input
          id="seeker-name"
          value={fullName}
          maxLength={120}
          autoComplete="name"
          onChange={(e) => setFullName(e.target.value)}
          aria-invalid={fieldErrors.fullName ? true : undefined}
          aria-describedby={fieldErrors.fullName ? 'seeker-name-error' : undefined}
        />
        {fieldErrors.fullName?.[0] && (
          <FieldError id="seeker-name-error">{fieldErrors.fullName[0]}</FieldError>
        )}
      </FieldGroup>

      <div className="grid gap-7 sm:grid-cols-2 sm:gap-5">
        <FieldGroup>
          <Label htmlFor="seeker-phone">Mobile number</Label>
          <Input
            id="seeker-phone"
            type="tel"
            value={phone}
            maxLength={32}
            autoComplete="tel"
            placeholder="+91 98200 11223"
            onChange={(e) => setPhone(e.target.value)}
            aria-describedby={
              fieldErrors.phone ? 'seeker-phone-hint seeker-phone-error' : 'seeker-phone-hint'
            }
            aria-invalid={fieldErrors.phone ? true : undefined}
          />
          <FieldHint id="seeker-phone-hint" className="flex items-start gap-1.5">
            <LockKeyhole className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
            <span>Kept private. It is released only when you accept a teacher, never before.</span>
          </FieldHint>
          {fieldErrors.phone?.[0] && (
            <FieldError id="seeker-phone-error">{fieldErrors.phone[0]}</FieldError>
          )}
        </FieldGroup>

        <FieldGroup>
          <Label htmlFor="seeker-city">Your city</Label>
          <Select
            id="seeker-city"
            value={cityId}
            onChange={(e) => setCityId(e.target.value)}
            aria-describedby="seeker-city-hint"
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
          <FieldHint id="seeker-city-hint">
            Used to show you teachers nearby. Your street address is never asked for.
          </FieldHint>
        </FieldGroup>
      </div>

      {error && (
        <p
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/8 p-3 text-sm leading-relaxed text-[var(--danger-text)]"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}

      <div className="border-t border-border pt-6">
        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {pending ? 'Saving…' : 'Continue'}
          {!pending && (
            <ArrowRight data-icon="trailing" className="rtl:rotate-180" aria-hidden="true" />
          )}
        </Button>
      </div>
    </form>
  );
}
