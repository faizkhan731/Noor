import 'server-only';

import { randomUUID } from 'node:crypto';

import { GOOGLE_TIMEOUT_MS } from './oauth';

/** Only ever a Meet URL: also enforced by a CHECK on `booking_meetings.url`. */
export const MEET_URL = /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/;

/**
 * The Calendar event that exists only to carry a Meet link.
 *
 * No `attendees`, and `sendUpdates=none` on the request: the student's email never
 * leaves Noor, and nobody is mailed an invitation. The link is delivered inside
 * Noor. The event lives on the teacher's own calendar, titled with the service
 * only — no student name, no booking reference.
 */
export function buildEventPayload(p: { service: string; now?: Date; minutes?: number }) {
  const start = p.now ?? new Date();
  const end = new Date(start.getTime() + (p.minutes ?? 60) * 60_000);
  return {
    summary: `Noor lesson — ${p.service}`.slice(0, 200),
    start: { dateTime: start.toISOString() },
    end: { dateTime: end.toISOString() },
    conferenceData: {
      createRequest: {
        requestId: randomUUID(),
        conferenceSolutionKey: { type: 'hangoutsMeet' },
      },
    },
  };
}

export const EVENTS_URL =
  'https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=none';

export type MeetResult = { ok: true; url: string } | { ok: false; reason: 'failed' | 'no_link' };

export async function createMeetLink(
  accessToken: string,
  p: { service: string; now?: Date },
  fetchImpl: typeof fetch = fetch,
): Promise<MeetResult> {
  try {
    const res = await fetchImpl(EVENTS_URL, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(buildEventPayload(p)),
      signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS),
      cache: 'no-store',
    });
    if (!res.ok) return { ok: false, reason: 'failed' };
    const json = (await res.json()) as {
      hangoutLink?: string;
      conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
    };
    const url =
      json.hangoutLink ??
      json.conferenceData?.entryPoints?.find((e) => e.entryPointType === 'video')?.uri;
    // Whatever Google returns must still look like a Meet URL before we store or show it.
    return url && MEET_URL.test(url) ? { ok: true, url } : { ok: false, reason: 'no_link' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}
