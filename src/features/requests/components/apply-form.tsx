'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';

import { useResilientRouter } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { Input, Label, Select, Textarea } from '@/shared/ui/field';

import { applyToRequest } from '../actions';

const PERIODS = [
  { value: '', label: 'No figure' },
  { value: 'month', label: 'per month' },
  { value: 'hour', label: 'per hour' },
  { value: 'session', label: 'per session' },
  { value: 'day', label: 'per day' },
  { value: 'event', label: 'per event' },
] as const;

const MIN_PITCH = 20;

/**
 * The scholar's reply to a request.
 *
 * The pitch is redacted by a BEFORE INSERT trigger, not here — a client-side
 * redactor is one curl away from being bypassed (migration 0032). What this
 * component does is *say so first*, and then report back when it happened, so a
 * scholar who pasted their number is told rather than left wondering why the
 * family never called.
 */
export function ApplyForm({ requestId, blocked }: { requestId: string; blocked?: string }) {
  // Guarded push — see `shared/navigation/resilient-router.ts`.
  const router = useResilientRouter();
  const [pitch, setPitch] = useState('');
  const [amount, setAmount] = useState('');
  const [period, setPeriod] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (blocked) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/10 p-5">
        <ShieldAlert
          className="mt-0.5 size-5 shrink-0 text-[var(--color-gold-800)]"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-2">
          <p className="text-base font-medium">You cannot reply to this one yet</p>
          <p className="text-base leading-relaxed text-subtle-foreground">{blocked}</p>
          <Button asChild size="md" variant="neutral" className="mt-1 self-start">
            <Link href="/onboarding/scholar/documents">Submit certificates</Link>
          </Button>
        </div>
      </div>
    );
  }

  const short = pitch.trim().length > 0 && pitch.trim().length < MIN_PITCH;

  return (
    <form
      className="flex flex-col gap-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const result = await applyToRequest({
            requestId,
            pitch,
            quotedAmount: amount.trim() === '' ? null : Number(amount),
            quotedPeriod: period === '' ? null : (period as 'hour'),
          });

          if (!result.ok) {
            setError(result.error.message);
            toast.error(result.error.message);
            return;
          }

          toast.success(
            result.data.redacted
              ? 'Reply sent — we removed the contact details from it.'
              : 'Your reply was sent.',
            {
              description: result.data.redacted
                ? 'What was removed is gone for good. Your own contact details are shared only if the family sends you an enquiry and you accept it.'
                : undefined,
            },
          );
          // No refresh: it would cancel this navigation. See request-form.tsx.
          router.push('/dashboard/applications');
        });
      }}
    >
      <div className="flex flex-col gap-2">
        <Label className="text-lg" htmlFor="pitch">
          Your reply
        </Label>
        <Textarea
          id="pitch"
          value={pitch}
          maxLength={1500}
          placeholder="Assalamu alaikum. I teach Qur’an with tajwid and have taught children of this age for six years. I am free in the evenings and would be glad to discuss further."
          onChange={(e) => setPitch(e.target.value)}
          aria-describedby="pitch-hint"
          aria-invalid={short ? true : undefined}
        />
        <p id="pitch-hint" className="text-base text-muted-foreground">
          Say what you teach and why you suit this family. Please leave out your phone number — it
          is removed automatically. Your contact details are shared only if the family sends you an
          enquiry and you accept it.
        </p>
        {short && (
          <p role="alert" className="text-base text-[var(--danger-text)]">
            A sentence or two, please — at least {MIN_PITCH} characters.
          </p>
        )}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-base font-medium">Your rate for this work (optional)</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            className="h-14"
            type="number"
            inputMode="numeric"
            min={0}
            value={amount}
            placeholder="4000"
            aria-label="Amount in rupees"
            onChange={(e) => setAmount(e.target.value)}
          />
          <Select
            className="h-14"
            value={period}
            aria-label="Rate period"
            onChange={(e) => setPeriod(e.target.value)}
          >
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="text-base text-[var(--danger-text)]">
          {error}
        </p>
      )}

      <Button type="submit" size="lg" disabled={pending || pitch.trim().length < MIN_PITCH}>
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
        {pending ? 'Sending…' : 'Send reply'}
      </Button>
    </form>
  );
}
