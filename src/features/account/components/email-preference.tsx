'use client';

import { useState, useTransition } from 'react';
import { BellRing, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { setEmailNotifications } from '../actions';

/**
 * The opt-out every notification email promises.
 *
 * Every email we send ends with "you can turn these off in your settings", so
 * this has to exist and has to work — a footer link to a control that isn't
 * there is the fastest way to earn a spam report instead of an unsubscribe.
 *
 * Optimistic, and reverts on failure. Waiting on a round trip to move a switch
 * feels broken, but silently keeping the new position after the save failed
 * would be a lie about a preference the person came here specifically to change.
 */
export function EmailPreference({ initial }: { initial: boolean }) {
  const [enabled, setEnabled] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const toggle = () => {
    const next = !enabled;
    setEnabled(next);
    setError(null);

    startTransition(async () => {
      const result = await setEmailNotifications({ enabled: next });
      if (!result.ok) {
        setEnabled(!next);
        setError(result.error.message);
        return;
      }
      // The switch moved before the save, so without this nothing ever said the
      // change had actually landed.
      toast.success(next ? 'Email notifications are on.' : 'Email notifications are off.');
    });
  };

  return (
    <section className="rounded-xl border border-border bg-surface p-6 shadow-sm sm:p-7">
      <div className="flex items-start gap-4">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-subtle text-primary-subtle-foreground ring-1 ring-primary/10 ring-inset"
        >
          <BellRing className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-base font-semibold text-accent-text">Notifications</p>
          <h2 className="mt-1 type-h3">Email</h2>
        </div>
      </div>

      <label className="mt-5 flex cursor-pointer items-start justify-between gap-6 rounded-lg border border-border p-4 transition-colors hover:bg-surface-sunken/70">
        <span className="text-base leading-relaxed text-subtle-foreground">
          <span className="block font-medium text-foreground">
            Email me about enquiries, messages and reviews
          </span>
          You will still see everything inside Noor either way. Turning this off only stops the
          email — it does not stop anyone reaching you.
        </span>
        {/* Still a native checkbox — keyboard, form and label behaviour for
            free — drawn as a switch. The off track is the muted-foreground
            token, so the control's boundary clears 3:1 in both states. */}
        <input
          type="checkbox"
          role="switch"
          checked={enabled}
          onChange={toggle}
          disabled={pending}
          className={[
            'relative mt-0.5 h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-muted-foreground transition-colors',
            'checked:bg-primary disabled:cursor-wait',
            "before:absolute before:start-0.5 before:top-0.5 before:size-5 before:rounded-full before:bg-surface before:shadow-sm before:content-['']",
            'before:transition-[translate] before:duration-200 checked:before:translate-x-5 rtl:checked:before:-translate-x-5',
            'motion-reduce:transition-none motion-reduce:before:transition-none',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]',
          ].join(' ')}
        />
      </label>

      {pending && (
        <p className="mt-3 flex items-center gap-2 text-base text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          Saving…
        </p>
      )}

      {error && (
        <p role="alert" className="mt-3 text-base text-[var(--danger-text)]">
          {error}
        </p>
      )}

      <p className="sr-only" aria-live="polite">
        {pending ? 'Saving your email preference.' : ''}
      </p>
    </section>
  );
}
