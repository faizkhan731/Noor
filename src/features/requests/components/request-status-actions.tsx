'use client';

import { useTransition } from 'react';
import { CheckCircle2, Loader2, Pause, Play, X } from 'lucide-react';
import { toast } from 'sonner';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';

import { setRequestStatus } from '../actions';
import type { OwnRequest } from '../queries';

/**
 * The seeker's control over their own request.
 *
 * Four states are reachable from here and `expired` is not one of them — that
 * is something time does, not something a seeker chooses, and offering it as a
 * button would let the board be gamed by re-opening stale posts. The schema
 * enforces the same restriction server-side.
 */
export function RequestStatusActions({ request }: { request: OwnRequest }) {
  // `router.refresh()` on Next 16.2.12 intermittently never commits, which used
  // to leave this control disabled with the change invisible. See
  // `shared/navigation/resilient-router.ts`.
  const { refresh } = useResilientRefresh(request.status);
  const [pending, startTransition] = useTransition();

  const set = (status: 'open' | 'paused' | 'fulfilled' | 'withdrawn', message: string) =>
    startTransition(async () => {
      const result = await setRequestStatus({ id: request.id, status });
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(message);
      refresh();
    });

  // Taken off the board by staff (migration 0046). Pausing or publishing would
  // change nothing a teacher can see — `browse_requests()` skips it whatever its
  // status, and re-opening it notifies nobody — so offering them would be a
  // control that lies. Closing it, or saying it was filled, is still the
  // poster's call and still true.
  const removed = request.removedAt !== null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {pending && (
        <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden="true" />
      )}

      {removed && request.status !== 'withdrawn' && request.status !== 'fulfilled' && (
        <Button
          variant="neutral"
          size="md"
          disabled={pending}
          onClick={() => set('fulfilled', 'Marked as filled. Congratulations.')}
        >
          <CheckCircle2 aria-hidden="true" />I found someone
        </Button>
      )}

      {!removed && request.status === 'open' && (
        <>
          <Button
            variant="neutral"
            size="md"
            disabled={pending}
            onClick={() => set('paused', 'Paused — teachers can no longer reply.')}
          >
            <Pause aria-hidden="true" />
            Pause
          </Button>
          <Button
            variant="neutral"
            size="md"
            disabled={pending}
            onClick={() => set('fulfilled', 'Marked as filled. Congratulations.')}
          >
            <CheckCircle2 aria-hidden="true" />I found someone
          </Button>
        </>
      )}

      {!removed && (request.status === 'paused' || request.status === 'expired') && (
        <Button
          size="md"
          disabled={pending}
          onClick={() => set('open', 'Live again — matching teachers have been notified.')}
        >
          <Play aria-hidden="true" />
          Publish
        </Button>
      )}

      {request.status !== 'withdrawn' && request.status !== 'fulfilled' && (
        <Button
          variant="ghost"
          size="md"
          disabled={pending}
          onClick={() => set('withdrawn', 'Request closed.')}
        >
          <X aria-hidden="true" />
          Close
        </Button>
      )}
    </div>
  );
}
