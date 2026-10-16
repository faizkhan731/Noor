'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';

import { cn } from '@/lib/utils/cn';
import { useResilientRefresh } from '@/shared/navigation/resilient-router';

import { markNotificationsRead } from './actions';
import { isHashHref } from '@/config/nav';

export type NotificationItem = {
  id: number;
  kind: string;
  title: string;
  body: string | null;
  url: string | null;
  readAt: string | null;
  createdAt: string;
};

function ago(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/**
 * Notification bell with a realtime feed.
 *
 * Subscribes to inserts for this user only; RLS on `notifications` authorises
 * the stream, so there is no separate check to keep in sync. The unread count is
 * served by a partial index (`where read_at is null`), because this is the
 * hottest read in the signed-in app.
 */
export function NotificationBell({
  userId,
  initial,
}: {
  userId: string;
  initial: NotificationItem[];
}) {
  const [items, setItems] = useState(initial);
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  /*
    The server's list wins whenever it arrives.

    `useState(initial)` reads its prop once, so the bell used to ignore every
    later render of the header: "Mark all read" on /dashboard/notifications
    refreshed the route, the header re-rendered with zero unread, and the bell
    went on showing the old count until a full reload. A refreshed `initial` is
    a new array, so a reference change is exactly "the server has spoken
    again"; adopting it during render needs no effect. It cannot drop a
    realtime arrival: the server's read happened after the insert it streamed.
  */
  const [seenInitial, setSeenInitial] = useState(initial);
  if (initial !== seenInitial) {
    setSeenInitial(initial);
    setItems(initial);
  }

  // Settled when the header has re-rendered with a fresh list.
  const { refresh } = useResilientRefresh(initial);

  const unread = items.filter((n) => !n.readAt).length;

  useEffect(() => {
    // The Supabase client is imported here rather than at module scope,
    // deliberately.
    //
    // Turbopack packs this component into the same shared chunk as the site
    // header, and the header renders on every page — so a static import put the
    // whole Supabase browser client (~242 KB raw, ~63 KB gzipped) into the
    // bundle of every visitor, including signed-out readers of /faq who can
    // never see a bell. Deferring it to the effect breaks that static edge, so
    // the realtime client only travels to browsers that actually open a socket.
    // Moving the `dynamic()` boundary up to the render site does not help: the
    // module graph, not the render, is what decides chunking.
    let cancelled = false;
    let dispose: (() => void) | undefined;

    void (async () => {
      const { createClient } = await import('@/lib/supabase/client');
      if (cancelled) return;

      const supabase = createClient();

      /*
        Authorise the socket *before* joining, or the join goes out as anon.

        On a fresh page the browser client has not yet read its session when
        this effect runs, so the realtime socket's token is still empty and the
        channel's join payload carries none. Realtime then evaluates the
        subscription as `anon`, for whom `notifications` has no grant, and
        rejects the filter ("invalid column for filter user_id") — the bell
        never updated live. The message thread got away with the same race only
        because it mounts later, after the session had been read.

        `setAuth()` with no argument resolves the token through the client's
        own session callback (and stays in callback mode, so a refreshed JWT is
        picked up automatically). The token only authenticates the socket;
        RLS on `notifications` is still what authorises each row.
      */
      await supabase.realtime.setAuth();
      if (cancelled) return;

      const channel = supabase
        .channel(`user:${userId}:notifications`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            const row = payload.new as {
              id: number;
              kind: string;
              title: string;
              body: string | null;
              url: string | null;
              read_at: string | null;
              created_at: string;
            };
            setItems((prev) => [
              {
                id: row.id,
                kind: row.kind,
                title: row.title,
                body: row.body,
                url: row.url,
                readAt: row.read_at,
                createdAt: row.created_at,
              },
              ...prev,
            ]);
          },
        )
        .subscribe((status, err) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            // Not fatal — the list is still correct on the next navigation —
            // but a silent failure here is how this went unnoticed.
            console.error('[notifications.realtime]', status, err?.message);
          }
        });

      dispose = () => void supabase.removeChannel(channel);
    })();

    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [userId]);

  // Dismiss on outside click and on Escape — a panel you cannot close without
  // hunting for the trigger again is a small daily irritation.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (panel.current && !panel.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  /*
    Through the server action, not a direct table write from the browser: every
    mutation goes through `createAction()` (rate limit, verified session), and
    the sidebar badge and the notifications page are server-rendered from the
    same rows, so they need the refresh that follows. The local update is
    optimistic; a failure puts the server's list back.
  */
  const markAllRead = async () => {
    const before = items;
    const now = new Date().toISOString();
    setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? now })));
    try {
      const result = await markNotificationsRead({});
      if (!result.ok) {
        setItems(before);
        return;
      }
      refresh();
    } catch {
      setItems(before);
    }
  };

  return (
    <div ref={panel} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        className="relative grid size-10 place-items-center rounded-lg text-subtle-foreground transition-colors hover:bg-surface-sunken hover:text-foreground"
      >
        <Bell className="size-4.5" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute end-1 top-1 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[0.625rem] font-semibold text-primary-foreground">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute end-0 top-12 z-50 w-80 overflow-hidden rounded-xl border border-border bg-surface shadow-lg">
          <div className="flex items-center justify-between border-b border-border p-3">
            <p className="text-sm font-medium">Notifications</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-xs text-primary underline underline-offset-4"
              >
                Mark all read
              </button>
            )}
          </div>

          <ul className="max-h-96 divide-y divide-[var(--border)] overflow-y-auto">
            {items.length === 0 && (
              <li className="p-6 text-center text-sm text-muted-foreground">Nothing yet.</li>
            )}
            {items.slice(0, 20).map((n) => {
              const inner = (
                <>
                  <p className="text-sm font-medium">{n.title}</p>
                  {n.body && (
                    <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {n.body}
                    </p>
                  )}
                  <p className="mt-1 text-[0.6875rem] text-muted-foreground">{ago(n.createdAt)}</p>
                </>
              );
              return (
                <li key={n.id} className={cn(!n.readAt && 'bg-primary-subtle/30')}>
                  {n.url && isHashHref(n.url) ? (
                    // A plain <a> for a URL with a fragment (e.g. `#alternatives`):
                    // a client navigation does not scroll to it on Next 16.2.12.
                    // See `isHashHref` in config/nav.ts.
                    <a
                      href={n.url}
                      onClick={() => setOpen(false)}
                      className="block p-3 transition-colors hover:bg-surface-sunken"
                    >
                      {inner}
                    </a>
                  ) : n.url ? (
                    <Link
                      href={n.url}
                      onClick={() => setOpen(false)}
                      className="block p-3 transition-colors hover:bg-surface-sunken"
                    >
                      {inner}
                    </Link>
                  ) : (
                    <div className="p-3">{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
