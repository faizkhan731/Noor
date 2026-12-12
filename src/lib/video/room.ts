import 'server-only';

import { createHmac } from 'node:crypto';

import { siteConfig } from '@/config/site';

/**
 * A video-lesson room name: stable per booking, unguessable, and one-way.
 *
 * `noor-` plus 24 hex characters (96 bits) of HMAC-SHA256(bookingId) keyed by a
 * server-side secret. The booking id is therefore never in the URL, and knowing
 * one room tells you nothing about another. Anyone holding the link can join, so
 * the link is only ever handed to a participant of an accepted booking
 * (see `features/booking/video.ts`).
 */
export function deriveRoomName(bookingId: string, secret: string): string {
  const digest = createHmac('sha256', secret).update(`noor-lesson:${bookingId}`).digest('hex');
  return `noor-${digest.slice(0, 24)}`;
}

/**
 * Reuses `RATE_LIMIT_SALT`, the one server-only secret production already
 * requires (`config/env.ts`), rather than adding a variable to every deployment.
 * Development gets a fixed fallback so rooms work without configuration; production
 * refuses to derive a room from a guessable key.
 */
function roomSecret(): string {
  const secret = process.env.RATE_LIMIT_SALT;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('RATE_LIMIT_SALT must be set in production — refusing to derive room names.');
  }
  return 'noor-dev-only-video-secret';
}

/** The join URL. Server-side only; callers must already have proven participation. */
export function lessonRoomUrl(bookingId: string): string {
  return `${siteConfig.videoLessons.roomBaseUrl}/${deriveRoomName(bookingId, roomSecret())}`;
}
