'use client';

import { useState, useTransition } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';

import { deleteSavedSearch, setSavedSearchNotify } from '../actions';

/**
 * One saved search's controls: alerts on/off, and remove.
 *
 * The switch is optimistic and reverts on failure, as the email preference in
 * Settings does — and for the same reason: a switch that waits on a round trip
 * feels broken, and one that keeps its new position after a failed save lies
 * about the very thing the person came here to change.
 */
export function SavedSearchControls({
  id,
  label,
  notify: initial,
}: {
  id: string;
  label: string;
  notify: boolean;
}) {
  const [notify, setNotify] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [removing, startRemove] = useTransition();
  // Settles when the row disappears from the list, which unmounts this control.
  const { refresh } = useResilientRefresh(id);

  const toggle = () => {
    const next = !notify;
    setNotify(next);
    startTransition(async () => {
      const result = await setSavedSearchNotify({ id, notify: next });
      if (!result.ok) {
        setNotify(!next);
        toast.error(result.error.message);
        return;
      }
      toast.success(next ? 'Alerts on for this search.' : 'Alerts off for this search.');
    });
  };

  const remove = () =>
    startRemove(async () => {
      const result = await deleteSavedSearch({ id });
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success('Saved search removed.');
      refresh();
    });

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <label className="flex cursor-pointer items-center gap-3 text-sm">
        {/* A native checkbox drawn as a switch — keyboard and label behaviour for
            free. Same construction as `features/account/email-preference.tsx`. */}
        <input
          type="checkbox"
          role="switch"
          checked={notify}
          onChange={toggle}
          disabled={pending}
          aria-label={`Alerts for ${label}`}
          className={[
            'relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-muted-foreground transition-colors',
            'checked:bg-primary disabled:cursor-wait',
            "before:absolute before:start-0.5 before:top-0.5 before:size-5 before:rounded-full before:bg-surface before:shadow-sm before:content-['']",
            'before:transition-[translate] before:duration-200 checked:before:translate-x-5 rtl:checked:before:-translate-x-5',
            'motion-reduce:transition-none motion-reduce:before:transition-none',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]',
          ].join(' ')}
        />
        <span aria-hidden="true" className="text-subtle-foreground">
          {notify ? 'Alerts on' : 'Alerts off'}
        </span>
      </label>

      <Button variant="ghost" size="sm" onClick={remove} disabled={removing}>
        {removing ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : (
          <Trash2 aria-hidden="true" />
        )}
        Remove<span className="sr-only"> {label}</span>
      </Button>
    </div>
  );
}
