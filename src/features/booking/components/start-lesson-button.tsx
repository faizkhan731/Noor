'use client';

import { useState, useTransition } from 'react';
import { Loader2, Video } from 'lucide-react';
import { toast } from 'sonner';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { startLesson } from '../lesson-actions';

/**
 * The teacher's "Start video lesson" when Google Meet is connected. Asks the server
 * to create (or return) the Meet link, then opens it in a new tab. If the browser
 * blocks the tab after the wait, the refreshed page shows "Join Google Meet" anyway.
 * A failed creation opens the Noor (Jitsi) room the server hands back, and says so.
 */
export function StartLessonButton({
  bookingId,
  label = 'Start video lesson',
  settled,
}: {
  bookingId: string;
  label?: string;
  /** The server-rendered lesson URL: it changes once a Meet link exists, which is how a stalled refresh is noticed. */
  settled: string;
}) {
  const { refresh } = useResilientRefresh(settled);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const start = () => {
    setError(null);
    startTransition(async () => {
      const result = await startLesson({ bookingId });
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      if (result.data.message) toast.message(result.data.message);
      window.open(result.data.url, '_blank', 'noopener,noreferrer');
      // A Jitsi fallback changes nothing on the server, so there is nothing to refresh.
      if (!result.data.message) refresh();
    });
  };

  return (
    <div>
      <Button type="button" size="md" onClick={start} disabled={pending} aria-busy={pending}>
        {pending ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : (
          <Video aria-hidden="true" />
        )}
        {pending ? 'Creating your lesson…' : label}
      </Button>
      {error && (
        <p role="alert" className="mt-2 max-w-prose text-base text-danger-text">
          {error}
        </p>
      )}
    </div>
  );
}
