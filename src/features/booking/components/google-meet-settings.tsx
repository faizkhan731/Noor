import { Video } from 'lucide-react';

import { ConnectGoogle } from './connect-google';
import { DisconnectGoogle } from './disconnect-google';

const FLASH: Record<string, string> = {
  connected: 'Google Meet is connected.',
  cancelled: 'Google Meet was not connected — you cancelled on Google’s page.',
  scope:
    'Google Meet was not connected: the permission to create meetings was not granted. Please try again and leave it ticked.',
  failed: 'We couldn’t connect Google Meet. Please try again.',
  unavailable: 'Google Meet isn’t set up on this site yet.',
  busy: 'Too many attempts. Please wait a minute and try again.',
  forbidden: 'Only teachers can connect Google Meet.',
};

/** The teacher's Google Meet card on the settings page. */
export function GoogleMeetSettings({
  configured,
  connected,
  flash,
}: {
  configured: boolean;
  connected: boolean;
  flash?: string;
}) {
  return (
    <section className="rounded-xl border border-border bg-surface p-6 shadow-sm sm:p-7">
      <div className="flex items-start gap-4">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-subtle text-primary-subtle-foreground ring-1 ring-primary/10 ring-inset"
        >
          <Video className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-base font-semibold text-accent-text">Teaching</p>
          <h2 className="mt-1 type-h3">Google Meet</h2>
        </div>
      </div>

      {flash && FLASH[flash] && (
        <p role="status" className="mt-4 text-base font-medium text-foreground">
          {FLASH[flash]}
        </p>
      )}

      <div className="mt-5">
        {connected ? (
          <div className="flex flex-col gap-3">
            <p className="text-base leading-relaxed text-subtle-foreground">
              Connected. “Start video lesson” creates a Google Meet link with your account. Noor can
              only create meetings — it does not read your calendar.
            </p>
            <DisconnectGoogle />
          </div>
        ) : (
          <ConnectGoogle configured={configured} next="/dashboard/settings" />
        )}
      </div>
    </section>
  );
}
