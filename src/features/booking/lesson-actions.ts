'use server';

import { updateTag } from 'next/cache';

import { createAction } from '@/lib/actions/create-action';
import { fail } from '@/lib/actions/errors';
import { disconnect } from '@/lib/google/connection';
import { createMeetForTeacher, type MeetOutcome } from '@/lib/google/lesson';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { lessonRoomUrl } from '@/lib/video/room';
import { bookingIdSchema } from './schemas';

const LESSON_STATUSES = ['accepted', 'confirmed', 'in_progress'];

const FALLBACK_COPY: Record<Exclude<MeetOutcome, { ok: true }>['reason'], string> = {
  failed: 'We couldn’t create a Google Meet — using a Noor video room instead.',
  revoked:
    'Your Google connection has expired — reconnect it in Settings. Using a Noor video room instead.',
  not_connected: 'Google Meet isn’t connected — using a Noor video room instead.',
  not_configured: 'We couldn’t create a Google Meet — using a Noor video room instead.',
};

export type StartLessonResult = {
  url: string;
  provider: 'google-meet' | 'jitsi';
  /** Set when Google was tried (or expected) and the Jitsi room is being used instead. */
  message: string | null;
};

/**
 * "Start video lesson" for a teacher. Creates the Google Meet link with the
 * teacher's own connected account and stores it on the booking; falls back to the
 * Jitsi room whenever that is not possible. Idempotent: a booking that already has
 * a link returns it and never creates a second meeting.
 *
 * The booking is read through the caller's own client, so RLS decides participation;
 * the link is written through the admin client because the teacher has no write path
 * to `booking_meetings` by design (migration 0049).
 */
export const startLesson = createAction(
  {
    name: 'booking.start_lesson',
    schema: bookingIdSchema,
    auth: 'scholar',
    rateLimit: 'lessonStart',
    audit: { subject: (input) => ({ type: 'booking', id: input.bookingId }) },
  },
  async (ctx, input) => {
    const supabase = await createClient();
    const { data: booking } = await supabase
      .from('bookings')
      .select('id, scholar_id, status, services(name)')
      .eq('id', input.bookingId)
      .maybeSingle();

    if (!booking) return fail('NOT_FOUND', 'We could not find that enquiry.');
    if (booking.scholar_id !== ctx.userId) {
      return fail('FORBIDDEN', 'Only the teacher on this enquiry can start the lesson.');
    }
    if (!LESSON_STATUSES.includes(booking.status)) {
      return fail('ILLEGAL_TRANSITION', 'A lesson can only start once the enquiry is accepted.');
    }

    const existing = await supabase
      .from('booking_meetings')
      .select('url')
      .eq('booking_id', booking.id)
      .maybeSingle();
    if (existing.data) {
      return {
        ok: true as const,
        data: { url: existing.data.url, provider: 'google-meet' as const, message: null },
      };
    }

    const jitsi = (message: string | null): { ok: true; data: StartLessonResult } => ({
      ok: true,
      data: { url: lessonRoomUrl(booking.id), provider: 'jitsi', message },
    });

    const outcome = await createMeetForTeacher(ctx.userId!, booking.services?.name ?? 'lesson');
    if (!outcome.ok) return jitsi(FALLBACK_COPY[outcome.reason]);

    // First writer wins; a concurrent second tap reads back the winner's link.
    const admin = createAdminClient();
    const { error } = await admin
      .from('booking_meetings')
      .upsert(
        { booking_id: booking.id, url: outcome.url },
        { onConflict: 'booking_id', ignoreDuplicates: true },
      );
    const stored = error
      ? null
      : (
          await admin
            .from('booking_meetings')
            .select('url')
            .eq('booking_id', booking.id)
            .maybeSingle()
        ).data;
    if (!stored) {
      console.error('[booking.start_lesson] could not store the meeting link');
      return jitsi(FALLBACK_COPY.failed);
    }

    updateTag(`bookings:${booking.scholar_id}`);
    return {
      ok: true as const,
      data: { url: stored.url, provider: 'google-meet' as const, message: null },
    };
  },
);

/** Delete the stored token and revoke it at Google (best effort). */
export const disconnectGoogle = createAction(
  {
    name: 'google.disconnect',
    auth: 'scholar',
    rateLimit: 'googleDisconnect',
    audit: true,
  },
  async (ctx) => {
    await disconnect(ctx.userId!);
    return { ok: true as const, data: { disconnected: true } };
  },
);
