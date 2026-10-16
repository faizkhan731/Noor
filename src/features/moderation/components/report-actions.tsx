'use client';

import { useState, useTransition } from 'react';
import { Loader2 } from 'lucide-react';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/field';
import { resolveReport } from '../actions';

/**
 * Triage: dismiss, action, or escalate.
 *
 * Escalation exists so a moderator who suspects a child-safety issue in a
 * report that was not filed as one can route it upward without having to
 * decide it themselves.
 */
export function ReportActions({
  reportId,
  takedown,
  subjectDown = false,
  isSafeguarding,
}: {
  reportId: string;
  /** What "Action" can also take down: a review (hidden) or a request (off the board). */
  takedown: 'review' | 'request' | null;
  /** Already hidden or taken down — nothing to offer. */
  subjectDown?: boolean;
  isSafeguarding: boolean;
}) {
  const canHideSubject = takedown !== null && !subjectDown;
  // The queue selects `status = 'open'`, so a resolved report stops rendering these
  // controls and unmounting is what stands the watchdog down. A refresh that
  // never commits leaves the row on screen looking untouched — the case the
  // reload exists for. See `shared/navigation/resilient-router.ts`.
  const { refresh } = useResilientRefresh(reportId);
  const [resolution, setResolution] = useState('');
  const [hide, setHide] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const decide = (status: 'actioned' | 'dismissed' | 'escalated') =>
    startTransition(async () => {
      setError(null);
      const result = await resolveReport({
        reportId,
        status,
        resolution: resolution || undefined,
        hideSubject: hide && status === 'actioned',
      });
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      // A partial success: the report closed but the review could not be hidden, so
      // it is still on the scholar's public profile. Surfaced rather than swallowed —
      // a moderator who believes they took content down and did not is worse off
      // than one who is told to try again.
      if (result.data.warning) setError(result.data.warning);
      refresh();
    });

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4">
      <Input
        value={resolution}
        onChange={(e) => setResolution(e.target.value)}
        placeholder="What did you decide, and why?"
        aria-label="Resolution note"
        className="h-10 text-sm"
      />

      {canHideSubject && (
        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={hide}
            onChange={(e) => setHide(e.target.checked)}
            className="size-4 accent-[var(--primary)]"
          />
          {takedown === 'request'
            ? 'Take this request off the board when actioning'
            : 'Hide this review when actioning'}
        </label>
      )}

      {error && (
        <p role="alert" className="text-sm text-[var(--danger-text)]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={pending} onClick={() => decide('actioned')}>
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          Action
        </Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => decide('dismissed')}>
          Dismiss
        </Button>
        {!isSafeguarding && (
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => decide('escalated')}>
            Escalate to admin
          </Button>
        )}
      </div>
    </div>
  );
}
