'use client';

import { useState, useTransition } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';

import { eraseMyAccount } from '../actions';
import { DELETE_CONFIRMATION } from '../schemas';
import { Button } from '@/shared/ui/button';
import { Input, Label } from '@/shared/ui/field';

/**
 * Account deletion.
 *
 * Two-step, and the second step is typing a phrase rather than ticking a box.
 * There is no undo here — that is the point of the feature — so the gesture that
 * triggers it has to be one nobody performs by accident, including on a shared
 * or borrowed phone.
 *
 * The copy states exactly what survives before anything is typed. Discovering
 * afterwards that your reviews are still up would feel like a broken promise,
 * even though it is the correct behaviour and the reason is a good one.
 */
export function DeleteAccount() {
  const [armed, setArmed] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const matches = phrase.trim().toLowerCase() === DELETE_CONFIRMATION;

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const result = await eraseMyAccount({ confirmation: phrase });
      if (!result.ok) {
        setError(result.error.fields?.confirmation?.[0] ?? result.error.message);
        return;
      }
      // A full navigation, not router.push: every cached RSC payload in this tab
      // belongs to an account that no longer exists.
      window.location.href = '/?deleted=1';
    });
  };

  return (
    <section className="rounded-xl border border-[var(--color-danger)]/30 bg-surface p-6 shadow-xs sm:p-7">
      <div className="flex items-start gap-4">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-lg bg-[var(--color-danger)]/12 text-[var(--danger-text)] ring-1 ring-[var(--color-danger)]/20 ring-inset"
        >
          <AlertTriangle className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-base font-semibold text-[var(--danger-text)]">Danger zone</p>
          <h2 className="mt-1 type-h3">Delete your account</h2>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-3 text-base leading-relaxed text-subtle-foreground">
        <p>
          Your name, phone number, date of birth, photo and any documents you uploaded are erased.
          Your email address is released, so you can sign up again later if you want to.
        </p>
        <p>
          <span className="font-medium text-foreground">{'What stays. '}</span>Reviews you have
          written remain, without your name on them — a scholar&rsquo;s standing is built on them,
          and they were about a real engagement. Records of bookings stay with the other party. If
          anyone has raised a safeguarding concern, that record is kept.
        </p>
        <p>This cannot be undone.</p>
      </div>

      {!armed ? (
        <Button
          type="button"
          variant="neutral"
          onClick={() => setArmed(true)}
          className="mt-6 border-[var(--color-danger)]/40 text-[var(--danger-text)]"
        >
          Delete my account
        </Button>
      ) : (
        <div className="mt-6 flex flex-col gap-3 rounded-lg border border-border bg-surface-sunken p-4">
          <Label className="text-lg" htmlFor="confirm-delete">
            Type{' '}
            <span className="font-mono font-medium text-foreground">{DELETE_CONFIRMATION}</span> to
            confirm
          </Label>
          <Input
            id="confirm-delete"
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
            autoComplete="off"
            aria-describedby={error ? 'delete-error' : undefined}
            aria-invalid={error ? true : undefined}
            className="h-11 h-14 max-w-sm text-base"
          />

          {error && (
            <p id="delete-error" role="alert" className="text-base text-[var(--danger-text)]">
              {error}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant="neutral"
              onClick={() => {
                setArmed(false);
                setPhrase('');
                setError(null);
              }}
              disabled={pending}
            >
              Keep my account
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={submit}
              disabled={!matches || pending}
            >
              {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
              {pending ? 'Deleting…' : 'Delete permanently'}
            </Button>
          </div>
        </div>
      )}

      <p className="sr-only" aria-live="polite">
        {pending ? 'Deleting your account.' : ''}
      </p>
    </section>
  );
}
