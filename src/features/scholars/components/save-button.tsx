'use client';

import { useOptimistic, useTransition } from 'react';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { toast } from 'sonner';

import { cn } from '@/lib/utils/cn';
import { useResilientRefresh, useResilientRouter } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';

import { setBookmark } from '../actions';

/**
 * Save a scholar for later.
 *
 * Optimistic, because the round trip is longer than the gesture feels: a heart
 * that waits 300ms to fill reads as a broken button and gets tapped twice.
 * `useOptimistic` reverts by itself when the transition settles, so a failure
 * puts the icon back without any manual bookkeeping.
 *
 * `signedIn` decides between saving and a prompt. Rendering the button as if it
 * worked and failing at the action would waste the tap; the server component
 * that renders this already knows the answer.
 */
export function SaveButton({
  scholarId,
  scholarName,
  saved,
  signedIn,
  variant = 'icon',
}: {
  scholarId: string;
  scholarName: string;
  saved: boolean;
  signedIn: boolean;
  variant?: 'icon' | 'full';
}) {
  // Guarded refresh: the bookmark state flips once the refresh lands. See `shared/navigation/resilient-router.ts`.
  const { refresh } = useResilientRefresh(saved);
  // Push and replace go through the guarded navigator: a programmatic
  // navigation on Next 16.2.12 sometimes never commits, which would leave the
  // reader on the form they just submitted with no sign anything happened.
  // See `shared/navigation/resilient-router.ts`.
  const nav = useResilientRouter();
  const [optimistic, setOptimistic] = useOptimistic(saved);
  const [, startTransition] = useTransition();

  const label = optimistic ? `Remove ${scholarName} from saved` : `Save ${scholarName}`;

  const onClick = () => {
    if (!signedIn) {
      toast('Sign in to save profiles', {
        description: 'Saved teachers appear in your dashboard.',
        // Back to where they were — the profile or the exact filtered search —
        // rather than a bare /login that strands them on the dashboard. Read at
        // click time from `location`, not `useSearchParams()`, which would force
        // a Suspense boundary around every card for a value only this branch needs.
        // `/login` validates `next` as a same-origin path (`lib/auth/redirect.ts`).
        action: {
          label: 'Sign in',
          onClick: () => {
            const here = `${window.location.pathname}${window.location.search}`;
            nav.push(`/login?next=${encodeURIComponent(here)}`);
          },
        },
      });
      return;
    }

    startTransition(async () => {
      setOptimistic(!optimistic);
      const result = await setBookmark({ scholarId, saved: !optimistic });
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      refresh();
    });
  };

  const Icon = optimistic ? BookmarkCheck : Bookmark;

  if (variant === 'full') {
    return (
      <Button
        variant={optimistic ? 'secondary' : 'outline'}
        onClick={onClick}
        aria-pressed={optimistic}
      >
        <Icon aria-hidden="true" />
        {optimistic ? 'Saved' : 'Save'}
      </Button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={optimistic}
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-lg transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]',
        optimistic
          ? 'bg-primary-subtle text-primary'
          : 'text-muted-foreground hover:bg-surface-sunken hover:text-foreground',
      )}
    >
      <Icon className="size-4.5" aria-hidden="true" />
      {/* The icon carries no text, and `aria-pressed` alone does not name the
          control. A real sr-only string does. */}
      <span className="sr-only">{label}</span>
    </button>
  );
}
