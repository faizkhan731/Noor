'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { disconnectGoogle } from '../lesson-actions';

export function DisconnectGoogle() {
  // The card swaps to the Connect control once the refresh lands, unmounting this.
  const { refresh } = useResilientRefresh('connected');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const disconnect = () => {
    setError(null);
    startTransition(async () => {
      const result = await disconnectGoogle(undefined);
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      toast.success('Google Meet disconnected. Lessons will use a Noor video room.');
      refresh();
    });
  };

  return (
    <div>
      <Button type="button" variant="neutral" size="md" onClick={disconnect} disabled={pending}>
        {pending ? 'Disconnecting…' : 'Disconnect'}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-base text-danger-text">
          {error}
        </p>
      )}
    </div>
  );
}
