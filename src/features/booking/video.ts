import 'server-only';

import { createClient } from '@/lib/supabase/server';
import { lessonRoomUrl } from '@/lib/video/room';
import type { BookingStatus } from './schemas';

/** Statuses in which a lesson can actually happen: terms may be unsettled, but contact is shared. */
const LESSON_STATUSES: BookingStatus[] = ['accepted', 'confirmed', 'in_progress'];

/**
 * Join URLs for the bookings the caller may teach or learn in, by booking id.
 *
 * Read through the caller's own client, so RLS decides who is a participant — an id
 * that is not theirs simply returns no row and gets no URL. The URL is computed here
 * and never from client input.
 */
export async function getLessonUrls(bookingIds: string[]): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  if (bookingIds.length === 0) return urls;

  const supabase = await createClient();
  const { data } = await supabase
    .from('bookings')
    .select('id')
    .in('id', bookingIds)
    .in('status', LESSON_STATUSES);

  for (const row of data ?? []) urls.set(row.id, lessonRoomUrl(row.id));
  return urls;
}

export async function getLessonUrl(bookingId: string): Promise<string | null> {
  return (await getLessonUrls([bookingId])).get(bookingId) ?? null;
}

/** As `getLessonUrl`, plus which side of the booking the caller is (for wording only). */
export async function getLessonAccess(
  bookingId: string,
  userId: string,
): Promise<{ url: string; viewerIsScholar: boolean } | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('bookings')
    .select('id, scholar_id')
    .eq('id', bookingId)
    .in('status', LESSON_STATUSES)
    .maybeSingle();
  if (!data) return null;
  return { url: lessonRoomUrl(data.id), viewerIsScholar: data.scholar_id === userId };
}
