'use client';

import Link from 'next/link';
import { useTransition } from 'react';
import { BellPlus, BellRing, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { useResilientRefresh, useResilientRouter } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';

import { saveSearch } from '../actions';

/**
 * "Save this search" — and with it, an alert when a new scholar matches.
 *
 * docs/03 UF-1 puts "notify me on new match" on an empty result, which is where
 * it matters most: a family in a city Noor has not reached yet leaves with a
 * promise rather than a dead end. It also sits in the results header for any
 * filtered search, because a search with three results today is worth watching
 * too.
 *
 * The query is read from `location` at click time, as `SaveButton` does for its
 * sign-in `next`: `useSearchParams()` would force a Suspense boundary for a value
 * only the click needs. The server re-parses it, so nothing typed here is trusted.
 */
export function SaveSearchButton({
  savedId,
  signedIn,
  prominent = false,
}: {
  /** The viewer's saved search equal to this one, if they have it. */
  savedId: string | null;
  signedIn: boolean;
  /** The empty-state call to action, rather than the compact header control. */
  prominent?: boolean;
}) {
  const { refresh } = useResilientRefresh(savedId);
  const nav = useResilientRouter();
  const [pending, startTransition] = useTransition();

  if (savedId) {
    return (
      <Button asChild variant="secondary" size={prominent ? 'md' : 'sm'}>
        <Link href="/dashboard/saved-searches" prefetch={false}>
          <BellRing aria-hidden="true" />
          Search saved<span className="sr-only"> — manage your saved searches</span>
        </Link>
      </Button>
    );
  }

  const onClick = () => {
    if (!signedIn) {
      toast('Sign in to save this search', {
        description: 'We will tell you when a new scholar matches it.',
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
      const result = await saveSearch({ search: window.location.search });
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(result.data.alreadySaved ? 'Already saved.' : 'Search saved.', {
        description: 'We will tell you when a new scholar matches it.',
        action: {
          label: 'Manage',
          onClick: () => nav.push('/dashboard/saved-searches'),
        },
      });
      refresh();
    });
  };

  return (
    <Button
      variant={prominent ? 'primary' : 'outline'}
      size={prominent ? 'md' : 'sm'}
      onClick={onClick}
      disabled={pending}
    >
      {pending ? (
        <Loader2 className="animate-spin" aria-hidden="true" />
      ) : (
        <BellPlus aria-hidden="true" />
      )}
      {prominent ? 'Notify me when one joins' : 'Save search'}
    </Button>
  );
}
