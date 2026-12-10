'use client';

import { useTransition } from 'react';
import { CheckCheck, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';

import { markNotificationsRead } from './actions';

export function MarkAllRead({ disabled }: { disabled: boolean }) {
  // `router.refresh()` on Next 16.2.12 intermittently never commits, which used
  // to leave the change invisible with the control disabled. See
  // `shared/navigation/resilient-router.ts`.
  const { refresh } = useResilientRefresh(disabled);
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="neutral"
      size="md"
      disabled={disabled || pending}
      onClick={() =>
        startTransition(async () => {
          const result = await markNotificationsRead({});
          if (!result.ok) {
            toast.error(result.error.message);
            return;
          }
          // `refresh`, not local state: the sidebar badge is server-rendered
          // from the same count, and updating one without the other leaves a
          // stale number two inches away from an empty list.
          refresh();
        })
      }
    >
      {pending ? (
        <Loader2 className="animate-spin" aria-hidden="true" />
      ) : (
        <CheckCheck aria-hidden="true" />
      )}
      Mark all read
    </Button>
  );
}
