import Link from 'next/link';
import { MessageSquare } from 'lucide-react';

import { Button } from '@/shared/ui/button';
import type { BookingStatus } from '../schemas';
import { JoinLesson } from './join-lesson';

/**
 * What to do once an enquiry is accepted: message, then teach.
 *
 * Shown to both people; the wording follows the viewer. `videoUrl` is null when the
 * server did not issue one (wrong status), in which case only the message step shows.
 */
export function NextSteps({
  status,
  viewerIsScholar,
  counterpartyName,
  messageHref,
  videoUrl,
}: {
  status: BookingStatus;
  viewerIsScholar: boolean;
  counterpartyName: string;
  messageHref: string | null;
  videoUrl: string | null;
}) {
  if (!['accepted', 'confirmed', 'in_progress'].includes(status)) return null;
  const who = viewerIsScholar ? 'the student' : counterpartyName;

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-primary/20 bg-primary-subtle/40 p-5">
      <p className="text-lg leading-relaxed">
        <span className="font-semibold">
          {viewerIsScholar ? 'You accepted this enquiry.' : `${counterpartyName} accepted.`}
        </span>{' '}
        Phone and email are now shared. Message {who} to agree a time, then teach by video.
      </p>
      <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
        {messageHref && (
          <Button asChild variant="neutral" size="md">
            <Link href={messageHref}>
              <MessageSquare aria-hidden="true" />
              {viewerIsScholar ? 'Message the student' : 'Message your teacher'}
            </Link>
          </Button>
        )}
        {videoUrl && (
          <JoinLesson
            url={videoUrl}
            viewerIsScholar={viewerIsScholar}
            label={viewerIsScholar ? 'Start video lesson' : 'Join video lesson'}
          />
        )}
      </div>
    </div>
  );
}
