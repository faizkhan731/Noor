'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { Loader2, Send, Undo2 } from 'lucide-react';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { submitVerification, withdrawVerification } from '../actions';

/**
 * Submit and withdraw, the scholar's two verification actions.
 *
 * A leaf: the state machine that decides which of these is offered lives in
 * `panel.ts` and runs on the server, so this component holds nothing but the
 * call, the pending flag and the error.
 *
 * Withdrawing asks no confirmation, for the same reason unlisting does not
 * (PRD TS-7) — a scholar who wants their documents out of our queue should not
 * have to argue with a dialog. It is also not destructive: the row is kept, and
 * they can submit again.
 */
export function VerificationActions({
  canSubmit,
  canWithdraw,
  requestId,
  hasDocuments,
}: {
  canSubmit: boolean;
  canWithdraw: boolean;
  requestId: string | null;
  hasDocuments: boolean;
}) {
  // `router.refresh()` on Next 16.2.12 intermittently never commits, which used
  // to leave this control disabled with the change invisible. See
  // `shared/navigation/resilient-router.ts`.
  const { refresh } = useResilientRefresh(requestId);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (call: () => Promise<{ ok: boolean; error?: { message: string } }>) =>
    startTransition(async () => {
      setError(null);
      const result = await call();
      if (!result.ok) {
        setError(result.error?.message ?? 'Something went wrong.');
        return;
      }
      // The dashboard reads this per-user and uncached, so a refresh is the whole
      // of read-your-writes here — there is no cache tag to update.
      refresh();
    });

  return (
    <div className="flex flex-col items-start gap-3">
      {error && (
        <p role="alert" className="text-sm text-[var(--danger-text)]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {canSubmit && (
          <Button disabled={pending} onClick={() => run(() => submitVerification())}>
            {pending ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Send aria-hidden="true" />
            )}
            Submit for verification
          </Button>
        )}

        {canWithdraw && requestId && (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => run(() => withdrawVerification({ requestId }))}
          >
            {pending ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Undo2 aria-hidden="true" />
            )}
            Withdraw
          </Button>
        )}

        <Button asChild variant={canSubmit || canWithdraw ? 'ghost' : 'outline'} size="sm">
          <Link href="/onboarding/scholar/documents">
            {hasDocuments ? 'Manage documents' : 'Upload a certificate'}
          </Link>
        </Button>
      </div>
    </div>
  );
}
