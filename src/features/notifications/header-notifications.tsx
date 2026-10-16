import dynamic from 'next/dynamic';

import { getCurrentUser } from '@/lib/supabase/server';
import { createClient } from '@/lib/supabase/server';

/**
 * Lazily, and that matters more than it looks.
 *
 * `NotificationBell` opens a realtime subscription, so it pulls in the Supabase
 * browser client — 242 KB raw, ~63 KB gzipped. Next collects client references
 * from the *module graph*, not from what actually renders, so a plain top-level
 * import put that bundle in the shared layout chunk: every visitor to every
 * page downloaded the realtime client, including signed-out readers of /faq who
 * can never see a bell. `dynamic()` moves it to its own chunk, fetched only when
 * this component really returns one.
 */
const NotificationBell = dynamic(() =>
  import('./notification-bell').then((m) => m.NotificationBell),
);

/**
 * The bell, or nothing.
 *
 * Reads the session, so this is dynamic and the header wraps it in Suspense —
 * the rest of the header stays in the static shell (ADR-001).
 */
export async function HeaderNotifications() {
  const user = await getCurrentUser();
  if (!user) return null;

  const supabase = await createClient();
  const { data } = await supabase
    .from('notifications')
    .select('id, kind, title, body, url, read_at, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(20);

  return (
    <NotificationBell
      userId={user.id}
      initial={(data ?? []).map((n) => ({
        id: n.id,
        kind: n.kind,
        title: n.title,
        body: n.body,
        url: n.url,
        readAt: n.read_at,
        createdAt: n.created_at,
      }))}
    />
  );
}

/**
 * A bell-shaped hole, for the shells where the bell will certainly arrive.
 *
 * `<Suspense fallback={null}>` around this component is the exact shape that lost two
 * home-page sections in M7: a boundary that fails to resolve behind a null fallback
 * leaves no skeleton, no gap and no error — the feature simply is not there, and
 * nobody notices for four milestones.
 *
 * It is nonetheless the **right** fallback in `PublicShell`, and that is not a
 * concession. `HeaderNotifications` returns `null` for a signed-out visitor, who is
 * the overwhelming majority on a public route, so a space-occupying placeholder would
 * put a permanent empty square in the header of every marketing page for a control
 * that is never coming.
 *
 * `DashboardShell` is the opposite case: every route it wraps is behind
 * `requireUser`, so the bell always resolves to something, and reserving its 2.5rem
 * is both a missing-boundary signal and a fix for the sideways shift of the account
 * menu when it lands. So the two shells use different fallbacks on purpose, and the
 * difference is the audience rather than an oversight.
 *
 * `aria-hidden` with no text: there is nothing to announce about a control that has
 * not loaded, and announcing "notifications" before the count is known would be worse
 * than silence.
 */
export function HeaderNotificationsFallback() {
  return <div className="size-10 shrink-0" aria-hidden="true" />;
}
