import { Video } from 'lucide-react';

import { Button } from '@/shared/ui/button';

/**
 * The video-lesson entry point. A plain link to an external room in a new tab —
 * nothing is embedded, so the CSP needs no frame or media allowance (ADR-014).
 *
 * The URL arrives from the server, already proven to belong to a booking the viewer
 * takes part in; this component only draws it.
 */
export function JoinLesson({
  url,
  viewerIsScholar,
  label = 'Join video lesson',
  showNote = true,
  className,
}: {
  url: string;
  viewerIsScholar: boolean;
  label?: string;
  showNote?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <Button asChild size="md">
        <a href={url} target="_blank" rel="noopener noreferrer">
          <Video aria-hidden="true" />
          {label}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </Button>
      {showNote && (
        <p className="mt-2 max-w-prose text-base leading-relaxed text-muted-foreground">
          Opens in a new tab. Anyone with the link can join, so only share it with your{' '}
          {viewerIsScholar ? 'student' : 'teacher'}.
        </p>
      )}
    </div>
  );
}
