import { Video } from 'lucide-react';

import { Button } from '@/shared/ui/button';
import type { LessonInfo } from '../lesson-types';
import { StartLessonButton } from './start-lesson-button';

/**
 * The video-lesson entry point. A plain link to an external room in a new tab —
 * nothing is embedded, so the CSP needs no frame or media allowance (ADR-014).
 * The room is a Google Meet created by the teacher's own account when there is one
 * (ADR-015), otherwise the Jitsi fallback.
 *
 * The lesson arrives from the server, already proven to belong to a booking the
 * viewer takes part in; this component only draws it. A teacher with Google connected
 * and no Meet yet gets a button that creates one rather than a link.
 */
export function JoinLesson({
  lesson,
  viewerIsScholar,
  label,
  showNote = true,
  className,
}: {
  lesson: LessonInfo;
  viewerIsScholar: boolean;
  /** Wording for the Jitsi fallback; a Google Meet is always "Join Google Meet". */
  label?: string;
  showNote?: boolean;
  className?: string;
}) {
  const jitsiLabel = label ?? (viewerIsScholar ? 'Start video lesson' : 'Join video lesson');
  const startsMeet = viewerIsScholar && lesson.canStartMeet && lesson.bookingId;

  return (
    <div className={className}>
      {startsMeet ? (
        <StartLessonButton bookingId={lesson.bookingId!} label={jitsiLabel} settled={lesson.url} />
      ) : (
        <Button asChild size="md">
          <a href={lesson.url} target="_blank" rel="noopener noreferrer">
            <Video aria-hidden="true" />
            {lesson.provider === 'google-meet' ? 'Join Google Meet' : jitsiLabel}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </Button>
      )}
      {showNote && (
        <p className="mt-2 max-w-prose text-base leading-relaxed text-muted-foreground">
          Opens in a new tab. Anyone with the link can join, so only share it with your{' '}
          {viewerIsScholar ? 'student' : 'teacher'}.
        </p>
      )}
    </div>
  );
}
