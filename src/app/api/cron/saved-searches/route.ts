import { NextResponse } from 'next/server';

import { runSavedSearchAlerts } from '@/features/search/alerts';
import { bearerMatches } from '@/lib/security/bearer';

/**
 * Saved-search alerts, once a day (`vercel.json`), after maintenance.
 *
 * Its own route rather than a line in `/api/cron/maintenance`, for two reasons.
 * Maintenance expires bookings and downgrades verifications, which the E2E suite
 * must never trigger against shared fixtures — while this job is exactly what
 * the suite needs to drive to prove an alert arrives. And a slow search sweep
 * should not hold up the jobs that correct stale state.
 *
 * The alerts queue email through the notifications trigger (0025); the
 * five-minute email cron sends them, so this route does not drain.
 *
 * Same guard as maintenance, and for the same reason: it runs with service_role,
 * so it **fails closed** when `CRON_SECRET` is unset, and answers 404 to a wrong
 * secret rather than confirming the endpoint exists.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: 'CRON_SECRET is not configured; refusing to run privileged jobs.' },
      { status: 503 },
    );
  }
  if (!bearerMatches(request.headers.get('authorization'), secret)) {
    return new NextResponse('Not found', { status: 404 });
  }

  const result = await runSavedSearchAlerts();
  if (result.errors.length > 0) {
    return NextResponse.json(
      { error: 'Some saved searches could not be checked.', ...result },
      { status: 500 },
    );
  }
  return NextResponse.json(result);
}
