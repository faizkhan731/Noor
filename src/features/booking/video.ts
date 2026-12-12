import 'server-only';

import { readGoogleConfig } from '@/lib/google/config';
import { createClient } from '@/lib/supabase/server';
import { lessonRoomUrl } from '@/lib/video/room';
import type { LessonInfo } from './lesson-types';
import type { BookingStatus } from './schemas';

/** Statuses in which a lesson can actually happen: terms may be unsettled, but contact is shared. */
const LESSON_STATUSES: BookingStatus[] = ['accepted', 'confirmed', 'in_progress'];

/**
 * Whether Google Meet is switched on for this site and this teacher has connected.
 * `my_google_connection()` returns a boolean only — the token is unreachable here.
 */
export async function googleMeetReady(): Promise<{ configured: boolean; connected: boolean }> {
  if (!readGoogleConfig()) return { configured: false, connected: false };
  const supabase = await createClient();
  const { data } = await supabase.rpc('my_google_connection');
  return { configured: true, connected: data === true };
}

/**
 * Lesson links for the bookings the caller may teach or learn in, by booking id.
 *
 * Read through the caller's own client, so RLS decides who is a participant — an id
 * that is not theirs simply returns no row and gets no link. A stored Google Meet link
 * (`booking_meetings`, written only by the server) wins; otherwise the Jitsi room is
 * derived here and never from client input. A teacher who has Google connected and no
 * Meet link yet gets `canStartMeet`, so the button creates one instead of opening Jitsi.
 */
export async function getLessonUrls(
  bookingIds: string[],
  opts: { viewerIsScholar?: boolean } = {},
): Promise<Map<string, LessonInfo>> {
  const lessons = new Map<string, LessonInfo>();
  if (bookingIds.length === 0) return lessons;

  const supabase = await createClient();
  const [{ data }, { data: meetings }, google] = await Promise.all([
    supabase.from('bookings').select('id').in('id', bookingIds).in('status', LESSON_STATUSES),
    supabase.from('booking_meetings').select('booking_id, url').in('booking_id', bookingIds),
    opts.viewerIsScholar
      ? googleMeetReady()
      : Promise.resolve({ configured: false, connected: false }),
  ]);

  const meetUrls = new Map((meetings ?? []).map((m) => [m.booking_id, m.url]));
  for (const row of data ?? []) {
    const meet = meetUrls.get(row.id);
    lessons.set(
      row.id,
      meet
        ? { url: meet, provider: 'google-meet', bookingId: row.id }
        : {
            url: lessonRoomUrl(row.id),
            provider: 'jitsi',
            bookingId: row.id,
            canStartMeet: google.connected,
          },
    );
  }
  return lessons;
}

export async function getLessonUrl(
  bookingId: string,
  opts: { viewerIsScholar?: boolean } = {},
): Promise<LessonInfo | null> {
  return (await getLessonUrls([bookingId], opts)).get(bookingId) ?? null;
}

/** As `getLessonUrl`, plus which side of the booking the caller is (for wording only). */
export async function getLessonAccess(
  bookingId: string,
  userId: string,
): Promise<(LessonInfo & { viewerIsScholar: boolean }) | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('bookings')
    .select('id, scholar_id')
    .eq('id', bookingId)
    .in('status', LESSON_STATUSES)
    .maybeSingle();
  if (!data) return null;
  const viewerIsScholar = data.scholar_id === userId;
  const lesson = await getLessonUrl(data.id, { viewerIsScholar });
  return lesson ? { ...lesson, viewerIsScholar } : null;
}
