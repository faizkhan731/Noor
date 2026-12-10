'use client';

import { useEffect } from 'react';

import { WizardHeader } from '@/features/onboarding/components/wizard-header';
import { ErrorState } from '@/shared/feedback/error-state';
import { Container } from '@/shared/layout/container';

/**
 * Boundary for the onboarding wizard.
 *
 * The group has no shared layout — each onboarding page brings its own header —
 * so this one carries a minimal version of that chrome rather than rendering
 * naked inside the root layout.
 *
 * The copy is the point. The wizard autosaves per step (`use-step-save.ts`), so
 * a scholar who has just filled in six screens on a phone with patchy data needs
 * to be told, in the first sentence, that the work is on the server and the
 * "Everything saves as you go" promise in the header still holds. The generic
 * "something went wrong" invites them to close the tab and not come back — which
 * is the one outcome M4 was built to prevent.
 */
export default function OnboardingError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error('[error boundary: onboarding]', error);
  }, [error]);

  return (
    <div className="bg-background min-h-dvh">
      <WizardHeader />

      <main id="main">
        <Container>
          <ErrorState
            error={error}
            retry={unstable_retry}
            title="This step could not be loaded"
            description="Every step you have already completed is saved on the server, so nothing you typed is gone. Try again — you will come back to exactly where you were."
            homeHref="/dashboard"
            homeLabel="Back to dashboard"
          />
        </Container>
      </main>
    </div>
  );
}
