'use client';

import { useState, useTransition } from 'react';
import { Loader2, MessageSquareReply } from 'lucide-react';
import { toast } from 'sonner';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { Textarea } from '@/shared/ui/field';

import { replyToReview } from '../actions';

const MAX = 2000;

/**
 * The scholar's right of reply — one, public, permanent.
 *
 * `replyToReview` has been a complete, correct action since M6 with **zero call
 * sites**: `profile-sections.tsx` already renders `scholarReply`, so the public
 * profile could display a reply that nothing in the product was able to write.
 * This is that missing call site.
 *
 * "One reply" is enforced in three places and only one of them is this component:
 * the action refuses a second (`CONFLICT`), and the `protect_review_content`
 * trigger (migration 0017) refuses any change to `scholar_reply` once it is set,
 * along with any change to the rating or the author's words. So hiding the form
 * after a reply exists is a courtesy, not the rule.
 */
export function ReplyForm({ reviewId, authorName }: { reviewId: string; authorName: string }) {
  // The rail renders this form only while the review has no reply, so a landed
  // refresh unmounts it — which is what stands the watchdog down. A refresh that
  // never commits leaves the scholar looking at 'Reply publicly' again after a
  // success toast, which is the case the reload is for.
  const { refresh } = useResilientRefresh(reviewId);
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <Button variant="neutral" size="sm" onClick={() => setOpen(true)}>
        <MessageSquareReply aria-hidden="true" />
        Reply publicly
      </Button>
    );
  }

  return (
    <form
      className="flex w-full flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          setError(null);
          const result = await replyToReview({ reviewId, reply });
          if (!result.ok) {
            const fields = result.error.fields;
            setError(fields?.reply?.[0] ?? result.error.message);
            return;
          }
          toast.success('Your reply is now on your public profile.');
          setOpen(false);
          setReply('');
          // The action calls `updateTag` for the cached public profile; this
          // refreshes the uncached dashboard list the scholar is looking at.
          refresh();
        });
      }}
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`reply-${reviewId}`} className="text-base font-medium">
          Your reply to {authorName}
        </label>
        <Textarea
          id={`reply-${reviewId}`}
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          rows={4}
          maxLength={MAX}
          required
          autoFocus
          placeholder="Answer the substance, not the tone. Everyone considering you will read this."
        />
        <p className="text-base text-muted-foreground">
          {reply.length}/{MAX} · One reply per review, published on your profile, and it cannot be
          edited afterwards. You cannot change the rating or the review itself — the database will
          not allow it, which is what makes the reply worth reading.
        </p>
      </div>

      {error && (
        <p role="alert" className="text-base text-[var(--danger-text)]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending || reply.trim().length < 2}>
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          Publish reply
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
    </form>
  );
}
