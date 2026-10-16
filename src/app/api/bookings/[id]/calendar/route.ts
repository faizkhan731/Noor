import { NextResponse } from 'next/server';

import { siteConfig } from '@/config/site';
import { buildIcs } from '@/features/booking/ics';
import { getSessionContext } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';

/**
 * `.ics` export for an engagement.
 *
 * Reads through the **per-user** client, so RLS on `bookings` is what decides
 * whether this row is visible — the route adds no access rule of its own, and
 * therefore cannot drift from the policy. A signed-in stranger asking for
 * someone else's booking id gets the same 404 as a nonexistent one; telling them
 * apart would confirm the booking exists.
 *
 * Only offered from `accepted` onwards. A pending enquiry has no agreed date, and
 * putting a guess in someone's calendar is worse than offering nothing.
 */
const EXPORTABLE = new Set(['accepted', 'confirmed', 'in_progress', 'completed']);

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;

  const ctx = await getSessionContext();
  if (!ctx) return new NextResponse('Not found', { status: 404 });

  const supabase = await createClient();
  /*
    No `scholars ( profiles ( … ) )` embed, and that is the fix for a route that
    returned 404 for every booking. `scholars` → `profiles` has two paths
    (`scholars_id_fkey`, and through `bookmarks`), so PostgREST refused the
    select as ambiguous (PGRST201) — and the error was discarded, so `data` was
    null and the route reported "not found". Naming the key would have parsed,
    but still returned nothing to the seeker: `profiles` is self-plus-staff read,
    so the seeker cannot read the scholar's row. The name comes from
    `booking_counterparty_names()` (0029) instead, which both parties may call
    and whose return type cannot carry a contact column (PRD TS-1).
  */
  const { data, error } = await supabase
    .from('bookings')
    .select(
      `id, reference, status, mode, starts_on, ends_on, preferred_time, timezone,
       recurs_weekly_on, recurs_until, seeker_id, scholar_id,
       services ( name ),
       cities ( name, states ( name ) )`,
    )
    .eq('id', id)
    .maybeSingle();

  if (error) {
    // A query error is ours, not the caller's: say so rather than pretending
    // the booking does not exist, which is how this route hid a broken select.
    console.error('[bookings.calendar]', error.code, error.message);
    return new NextResponse('Could not prepare the calendar file.', { status: 500 });
  }

  if (!data || !EXPORTABLE.has(data.status)) {
    return new NextResponse('Not found', { status: 404 });
  }
  if (!data.starts_on) {
    return new NextResponse('This engagement has no agreed date yet.', { status: 409 });
  }

  const one = <T>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);
  const service = one(data.services as { name: string } | null);

  // The other party, from whichever side is asking: "Hifz class with Hafiz
  // Bilal" in the seeker's calendar, "… with Fatima" in the scholar's.
  const counterpartyId = data.seeker_id === ctx.user.id ? data.scholar_id : data.seeker_id;
  const { data: names, error: namesError } = await supabase.rpc('booking_counterparty_names');
  if (namesError) {
    // A calendar entry without a name is still worth having; log and carry on.
    console.error('[bookings.calendar] names', namesError.message);
  }
  const counterpartyName = names?.find((n) => n.user_id === counterpartyId)?.display_name ?? null;
  const city = one(data.cities as { name: string; states: unknown } | null);
  const stateName = one(city?.states as { name: string } | null)?.name;

  const serviceName = service?.name ?? 'Engagement';
  const location =
    data.mode === 'online'
      ? 'Online'
      : [city?.name, stateName].filter(Boolean).join(', ') || 'In person';

  const url = `${siteConfig.url}/dashboard/requests/${data.id}`;

  const ics = buildIcs({
    // Stable across re-downloads, so a calendar updates the existing entry
    // instead of creating a duplicate every time someone clicks the button.
    uid: `booking-${data.id}@noor`,
    startsOn: data.starts_on,
    endsOn: data.ends_on,
    preferredTime: data.preferred_time,
    recursWeeklyOn: data.recurs_weekly_on,
    recursUntil: data.recurs_until,
    timeZone: data.timezone ?? 'Asia/Kolkata',
    summary: counterpartyName ? `${serviceName} with ${counterpartyName}` : serviceName,
    description: [
      `Noor engagement ${data.reference}.`,
      data.mode === 'online' ? 'Held online.' : 'Held in person.',
      `Details: ${url}`,
    ].join('\n'),
    location,
    url,
    status: data.status === 'accepted' ? 'TENTATIVE' : 'CONFIRMED',
    stamp: new Date(),
  });

  return new NextResponse(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="noor-${data.reference}.ics"`,
      // A booking's date can change; never let a proxy pin an old one.
      'Cache-Control': 'private, no-store',
    },
  });
}
