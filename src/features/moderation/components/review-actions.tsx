'use client';

import { useState, useTransition } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/field';

import { setReviewHidden } from '../actions';

/**
 * Hide or restore a review.
 *
 * "Hide", never "delete" — a deleted review cannot be appealed, and the rating
 * aggregates already exclude hidden rows, so hiding achieves the moderation
 * outcome without destroying the record of what was said.
 */
export function ReviewActions({ reviewId, hidden }: { reviewId: string; hidden: boolean }) {
  // `router.refresh()` on Next 16.2.12 intermittently never commits, which used
  // to leave this control disabled with the change invisible. See
  // `shared/navigation/resilient-router.ts`.
  const { refresh } = useResilientRefresh(hidden);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [pending, startTransition] = useTransition();

  const run = (next: boolean, why?: string) =>
    startTransition(async () => {
      const result = await setReviewHidden({ reviewId, hidden: next, reason: why });
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(next ? 'Review hidden.' : 'Review restored.');
      setOpen(false);
      setReason('');
      refresh();
    });

  if (hidden) {
    return (
      <Button variant="neutral" size="sm" disabled={pending} onClick={() => run(false)}>
        {pending ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : (
          <Eye aria-hidden="true" />
        )}
        Restore
      </Button>
    );
  }

  if (!open) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <EyeOff aria-hidden="true" />
        Hide
      </Button>
    );
  }

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(true, reason.trim() || undefined);
      }}
    >
      <Input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Reason (optional)"
        aria-label="Reason for hiding this review"
        maxLength={300}
        className="h-9 w-56 text-sm"
        autoFocus
      />
      <Button type="submit" variant="destructive" size="sm" disabled={pending}>
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
        Hide
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </form>
  );
}
