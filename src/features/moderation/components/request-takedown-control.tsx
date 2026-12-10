'use client';

import { useState, useTransition } from 'react';
import { EyeOff, Loader2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/field';

import { setRequestRemoved } from '../actions';

/**
 * Take a request off the board, or put it back (migration 0046).
 *
 * The same inline disclosure as `SuspendControl`, for the same reason — one text
 * field does not justify a dialog and its focus trap, and revealing it in place
 * keeps the tab order the reading order.
 *
 * The reason is required to take a request down and is recorded in the audit
 * row only. The poster is told, in neutral words, that it was taken off the
 * board — never the reason, which may answer a report they must not learn about.
 */
export function RequestTakedownControl({
  requestId,
  title,
  removed,
}: {
  requestId: string;
  title: string;
  removed: boolean;
}) {
  // The row's own server-rendered state is the signal: when it flips, the
  // refresh landed. See `shared/navigation/resilient-router.ts`.
  const { refresh } = useResilientRefresh(removed);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (remove: boolean) =>
    startTransition(async () => {
      setError(null);
      const result = await setRequestRemoved({
        requestId,
        remove,
        reason: remove ? reason : undefined,
      });
      if (!result.ok) {
        // Kept on screen, not only toasted: "only an admin can restore it" is
        // the answer to the moderator's next question, and a toast scrolls away.
        setError(result.error.fields?.reason?.[0] ?? result.error.message);
        return;
      }
      toast.success(remove ? 'Taken off the board.' : 'Back on the board.');
      setOpen(false);
      setReason('');
      refresh();
    });

  if (removed) {
    return (
      <div className="flex flex-col items-end gap-1.5">
        <Button variant="neutral" size="sm" disabled={pending} onClick={() => run(false)}>
          {pending ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Undo2 aria-hidden="true" />
          )}
          Restore<span className="sr-only"> “{title}” to the board</span>
        </Button>
        {error && (
          <p role="alert" className="max-w-xs text-end text-sm text-[var(--danger-text)]">
            {error}
          </p>
        )}
      </div>
    );
  }

  if (!open) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <EyeOff aria-hidden="true" />
        Take down<span className="sr-only"> “{title}”</span>
      </Button>
    );
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(true);
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Reason (recorded, not shown to the poster)"
          aria-label={`Reason for taking down “${title}”`}
          maxLength={500}
          className="h-9 w-72 text-sm"
          autoFocus
        />
        <Button
          type="submit"
          variant="destructive"
          size="sm"
          disabled={pending || reason.trim().length < 3}
        >
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          Take down
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
        >
          Cancel
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-[var(--danger-text)]">
          {error}
        </p>
      )}
    </form>
  );
}
