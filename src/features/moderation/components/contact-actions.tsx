'use client';

import { useState, useTransition } from 'react';
import { Loader2 } from 'lucide-react';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/field';

import { resolveContactMessage } from '../actions';

/**
 * Close out a contact message, with a note.
 *
 * Same shape as `ReportActions` deliberately — one triage vocabulary across both
 * inboxes, since both reuse `report_status`. There is no "escalate": the routing
 * decision was already made by the sender's choice of topic, and the RLS partition
 * means a moderator never sees a safeguarding message to escalate in the first
 * place.
 */
export function ContactActions({ messageId }: { messageId: string }) {
  // The queue selects `status = 'open'`, so a handled message stops rendering these
  // controls and unmounting is what stands the watchdog down. A refresh that
  // never commits leaves the row on screen looking untouched — the case the
  // reload exists for. See `shared/navigation/resilient-router.ts`.
  const { refresh } = useResilientRefresh(messageId);
  const [resolution, setResolution] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const decide = (status: 'actioned' | 'dismissed') =>
    startTransition(async () => {
      setError(null);
      const result = await resolveContactMessage({
        messageId,
        status,
        resolution: resolution || undefined,
      });
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      refresh();
    });

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4">
      <Input
        value={resolution}
        onChange={(e) => setResolution(e.target.value)}
        placeholder="What did you do about it?"
        aria-label="Resolution note"
        maxLength={1000}
        className="h-10 text-sm"
      />

      {error && (
        <p role="alert" className="text-sm text-[var(--danger-text)]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={pending} onClick={() => decide('actioned')}>
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          Mark handled
        </Button>
        <Button size="sm" variant="neutral" disabled={pending} onClick={() => decide('dismissed')}>
          Dismiss
        </Button>
      </div>
    </div>
  );
}
