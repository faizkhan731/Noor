import { NextResponse } from 'next/server';

import { drainEmailOutbox } from '@/features/email/drain';
import { bearerMatches } from '@/lib/security/bearer';

/**
 * The email drain, on its own schedule.
 *
 * Separate from `/api/cron/maintenance` because the two want opposite
 * frequencies. Expiring bookings and lapsing badges are daily housekeeping;
 * "someone has enquired about your services" is worth minutes, not hours. A
 * notification email that arrives the following morning has already failed at
 * the job it exists to do.
 *
 * Same shared secret and the same fail-closed behaviour as the daily job: an
 * unauthenticated caller cannot make us send mail, and an unconfigured
 * deployment refuses rather than running privileged work in the open.
 *
 * Safe to call repeatedly and concurrently — `claim_email_batch` takes rows with
 * `FOR UPDATE SKIP LOCKED`, so overlapping runs divide the queue instead of
 * duplicating it.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: 'CRON_SECRET is not configured; refusing to run privileged jobs.' },
      { status: 503 },
    );
  }

  // Constant-time, and the same helper as the daily job so the two cannot drift.
  if (!bearerMatches(request.headers.get('authorization'), secret)) {
    return new NextResponse('Not found', { status: 404 });
  }

  return NextResponse.json(await drainEmailOutbox(50));
}
