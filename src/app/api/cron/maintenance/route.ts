import { NextResponse } from 'next/server';

import { drainEmailOutbox } from '@/features/email/drain';
import { bearerMatches } from '@/lib/security/bearer';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Scheduled maintenance: the things that must happen because time passed.
 *
 * Three jobs, all of them corrections to state that has quietly stopped being
 * true:
 *
 *   - `expire_stale_bookings`      — a pending enquiry nobody answered still
 *                                    reads as live in a seeker's dashboard.
 *   - `warn_expiring_documents`    — notice, before the badge goes.
 *   - `expire_stale_verifications` — a badge whose paperwork has lapsed (TS-8).
 *
 * Warn before expire, in that order and deliberately: run the other way round
 * and a scholar whose document lapsed today would be downgraded first and warned
 * second, which reads as a threat after the fact.
 *
 * All three are `service_role`-only in the database, so this uses the admin
 * client. That makes the route itself the only thing standing between the public
 * internet and a privileged call — hence the shared secret, and hence it **fails
 * closed** when the secret is unset. An unconfigured cron endpoint that runs
 * anyway is an unauthenticated write endpoint.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: 'CRON_SECRET is not configured; refusing to run privileged jobs.' },
      { status: 503 },
    );
  }

  // Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`. Compared in constant
  // time — see `lib/security/bearer.ts` for why `!==` was not good enough and why
  // hashing first is the part that matters.
  if (!bearerMatches(request.headers.get('authorization'), secret)) {
    return new NextResponse('Not found', { status: 404 });
  }

  const supabase = createAdminClient();

  const bookings = await supabase.rpc('expire_stale_bookings');
  // Sequential, not concurrent: warn first, then expire. See the note above.
  const warned = await supabase.rpc('warn_expiring_documents', { p_within_days: 30 });
  const expired = await supabase.rpc('expire_stale_verifications');

  // Last, because the three jobs above queue notifications and therefore email.
  // Draining afterwards means an expiry warning goes out on the same run that
  // produced it, rather than waiting for the next one.
  const email = await drainEmailOutbox(50);

  const errors = [bookings.error, warned.error, expired.error].filter(Boolean);
  if (errors.length > 0) {
    return NextResponse.json(
      { error: 'One or more jobs failed.', details: errors.map((e) => e?.message) },
      { status: 500 },
    );
  }

  return NextResponse.json({
    bookingsExpired: bookings.data ?? 0,
    documentsWarned: warned.data ?? 0,
    verificationsExpired: expired.data ?? 0,
    email,
  });
}
