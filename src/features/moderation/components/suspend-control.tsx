'use client';

import { useState, useTransition } from 'react';
import { Loader2, ShieldOff, Undo2 } from 'lucide-react';
import { toast } from 'sonner';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/field';

import { setSuspension } from '../actions';

/**
 * Suspend, with a reason, inline.
 *
 * Not a modal: a `<dialog>` or a portal here would be one more thing to trap
 * focus in correctly, and this is a single text field. Revealing it in place
 * keeps the tab order the same as the reading order.
 *
 * The reason is required by the action, not merely by this form — it is written
 * to the audit log, and a suspension nobody can explain later is a suspension
 * that gets reversed by the next person on shift. Restoring needs no reason, and
 * `suspendSchema` expresses both halves of that rule so this form and the server
 * cannot disagree about it.
 *
 * Lives in `features/moderation`, not `features/admin`, because the action it
 * drives does — and a client component in one slice importing an action from a
 * sibling slice is the import direction the architecture forbids. `app/` may reach
 * into any feature, so `/admin/users` renders it from here.
 */
export function SuspendControl({
  userId,
  name,
  suspended,
}: {
  userId: string;
  name: string;
  suspended: boolean;
}) {
  // `router.refresh()` on Next 16.2.12 intermittently never commits, which used
  // to leave this control disabled with the change invisible. See
  // `shared/navigation/resilient-router.ts`.
  const { refresh } = useResilientRefresh(suspended);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [pending, startTransition] = useTransition();

  const run = (suspend: boolean) =>
    startTransition(async () => {
      const result = await setSuspension({ userId, suspend, reason: suspend ? reason : undefined });
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(suspend ? `${name} has been suspended.` : `${name} has been restored.`);
      setOpen(false);
      setReason('');
      refresh();
    });

  if (suspended) {
    return (
      <Button variant="neutral" size="sm" disabled={pending} onClick={() => run(false)}>
        {pending ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : (
          <Undo2 aria-hidden="true" />
        )}
        Restore
      </Button>
    );
  }

  if (!open) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <ShieldOff aria-hidden="true" />
        Suspend
      </Button>
    );
  }

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(true);
      }}
    >
      <Input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Reason (recorded)"
        aria-label={`Reason for suspending ${name}`}
        maxLength={500}
        className="h-9 w-56 text-sm"
        autoFocus
      />
      <Button type="submit" variant="destructive" size="sm" disabled={pending || !reason.trim()}>
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
        Confirm
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </form>
  );
}
