import { NextResponse } from 'next/server';

import { publicDb } from '@/lib/supabase/public';

/**
 * Liveness and readiness for uptime monitoring.
 *
 * "Is the process up" is nearly useless on its own — a Next server answers on
 * :3000 quite happily while every request 500s because the database is
 * unreachable. So this actually touches Postgres, through the same public client
 * the marketing pages use, and reports `degraded` when that fails.
 *
 * **It deliberately reveals nothing.** No version numbers, no environment names,
 * no error text from the database, no table names. A health endpoint is
 * unauthenticated by necessity, which makes it the cheapest reconnaissance
 * target on the site; the answer is one word plus a duration.
 *
 * No `export const dynamic` — Cache Components rejects that segment config, and
 * it would be redundant: a route handler with no `'use cache'` is dynamic
 * already, and the response is explicitly `no-store`.
 */
export async function GET(): Promise<NextResponse> {
  const startedAt = Date.now();

  let databaseOk = false;
  try {
    // The lightest read that proves the connection, the credentials and RLS are
    // all working: a count against a table anon is granted to read.
    const { error } = await publicDb.from('services').select('id', { head: true, count: 'exact' });
    databaseOk = !error;
  } catch {
    databaseOk = false;
  }

  const body = {
    status: databaseOk ? 'ok' : 'degraded',
    database: databaseOk ? 'ok' : 'unreachable',
    latencyMs: Date.now() - startedAt,
  };

  return NextResponse.json(body, {
    // 503 when degraded, so a monitor's default "expect 2xx" check is enough
    // and nobody has to remember to parse the body.
    status: databaseOk ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
