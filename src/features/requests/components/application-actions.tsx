'use client';

import { useTransition } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';

import { decideApplication, withdrawApplication } from '../actions';

/**
 * The seeker's two buttons on an applicant.
 *
 * Both sides of the decision are offered, and "Not for us" is not hidden behind
 * a menu. Silence is the worst outcome for the scholar — they cannot tell a
 * rejection from an unread message, so they keep the slot open and stop applying
 * elsewhere. Declining sends a notification (see `decideApplication`).
 */
export function ApplicantActions({
  applicationId,
  status,
}: {
  applicationId: string;
  status: 'sent' | 'shortlisted' | 'declined' | 'withdrawn';
}) {
  // `router.refresh()` on Next 16.2.12 intermittently never commits, which used to
  // leave the decision invisible with both buttons disabled. See
  // `shared/navigation/resilient-router.ts`.
  const { refresh } = useResilientRefresh(status);
  const [pending, startTransition] = useTransition();

  const decide = (next: 'shortlisted' | 'declined') =>
    startTransition(async () => {
      const result = await decideApplication({ id: applicationId, status: next });
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(next === 'shortlisted' ? 'Shortlisted.' : 'They have been told.');
      refresh();
    });

  if (status === 'shortlisted') {
    return (
      <div className="flex items-center gap-3">
        <span className="flex items-center gap-1.5 text-sm text-[var(--success-text)] dark:text-[oklch(0.78_0.14_155)]">
          <Check className="size-4" aria-hidden="true" />
          Shortlisted
        </span>
        <Button variant="ghost" size="sm" disabled={pending} onClick={() => decide('declined')}>
          Undo
        </Button>
      </div>
    );
  }

  if (status === 'declined') {
    return (
      <div className="flex items-center gap-3">
        <span className="text-sm text-muted-foreground">Not selected</span>
        <Button variant="ghost" size="sm" disabled={pending} onClick={() => decide('shortlisted')}>
          Reconsider
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" disabled={pending} onClick={() => decide('shortlisted')}>
        {pending ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : (
          <Check aria-hidden="true" />
        )}
        Shortlist
      </Button>
      <Button variant="outline" size="sm" disabled={pending} onClick={() => decide('declined')}>
        <X aria-hidden="true" />
        Not for us
      </Button>
    </div>
  );
}

/** The scholar's side: withdraw a reply they have thought better of. */
export function WithdrawApplication({ applicationId }: { applicationId: string }) {
  // No settled prop here: a withdrawn application stops rendering this control at
  // all, and unmounting is what stands the watchdog down. If the refresh never
  // arrives the button is still on screen with nothing withdrawn, which is
  // precisely the case the reload is for.
  const { refresh } = useResilientRefresh(applicationId);
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await withdrawApplication({ id: applicationId });
          if (!result.ok) {
            toast.error(result.error.message);
            return;
          }
          toast.success('Reply withdrawn.');
          refresh();
        })
      }
    >
      {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
      Withdraw
    </Button>
  );
}
