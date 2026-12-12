import { Video } from 'lucide-react';

import { Button } from '@/shared/ui/button';

/**
 * "Connect Google Meet" for a teacher. A plain link to the OAuth start route: it
 * redirects off-site, which a form post could not (CSP `form-action 'self'`).
 * When the site has no Google credentials the control is shown disabled with the
 * reason, rather than vanishing, so the teacher is not left wondering.
 */
export function ConnectGoogle({
  configured,
  next,
  className,
}: {
  configured: boolean;
  /** Where to return after Google: an internal path. */
  next: string;
  className?: string;
}) {
  return (
    <div className={className}>
      {configured ? (
        <Button asChild variant="neutral" size="md">
          <a href={`/api/google/connect?next=${encodeURIComponent(next)}`}>
            <Video aria-hidden="true" />
            Connect Google Meet
          </a>
        </Button>
      ) : (
        <Button type="button" variant="neutral" size="md" disabled>
          <Video aria-hidden="true" />
          Connect Google Meet
        </Button>
      )}
      <p className="mt-2 max-w-prose text-base leading-relaxed text-muted-foreground">
        {configured ? (
          <>
            Lets Noor create a Google Meet link for each lesson.
            <br />
            Noor can only create meetings — it does not read your calendar.
          </>
        ) : (
          <>Google Meet isn’t set up on this site yet. Lessons use a Noor video room.</>
        )}
      </p>
    </div>
  );
}
