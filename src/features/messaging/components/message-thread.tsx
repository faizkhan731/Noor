'use client';

import { useEffect, useOptimistic, useRef, useState, useTransition, type ReactNode } from 'react';
import { EyeOff, Loader2, Send, ShieldCheck } from 'lucide-react';

import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils/cn';
import { usePrefersReducedMotion } from '@/shared/motion/use-reduced-motion';
import { Button } from '@/shared/ui/button';
import { Textarea } from '@/shared/ui/field';
import { markConversationRead, sendMessage } from '../actions';

export type Message = {
  id: number | string;
  senderId: string;
  body: string;
  redacted: boolean;
  createdAt: string;
};

/**
 * Deliberately **not** through `lib/format/date`, and deliberately with no zone.
 *
 * This is a Client Component, so `toLocaleTimeString()` runs in the reader's browser
 * and resolves to the reader's own clock — which is exactly right for "when did this
 * message arrive". Every function in `lib/format/date` requires an explicit zone
 * because a *Server* Component would otherwise silently use the host's; here there is
 * no host to be wrong about.
 */
function time(iso: string) {
  const d = new Date(iso);
  const clock = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return clock;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  // A bare clock time on a day-old message reads as "today" — say which day.
  const day =
    d.toDateString() === yesterday.toDateString()
      ? 'Yesterday'
      : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `${day}, ${clock}`;
}

/**
 * Booking-scoped conversation.
 *
 * Realtime subscribes to INSERTs on this conversation only. The subscription is
 * authorised by the same RLS policy as a normal read — there is no second
 * authorisation model to keep in sync (docs/08 §8).
 */
export function MessageThread({
  conversationId,
  viewerId,
  initialMessages,
  contactUnlocked,
  counterpartyName,
  reportSlot,
  kind = 'booking',
}: {
  conversationId: string;
  viewerId: string;
  initialMessages: Message[];
  contactUnlocked: boolean;
  counterpartyName: string;
  /**
   * What the conversation hangs off. A reply on the requests board has no
   * enquiry to accept, and its redaction is permanent (ADR-004) — so promising
   * that details are "shared once the enquiry is accepted" was untrue there.
   */
  kind?: 'booking' | 'application';
  /**
   * The report affordance for this conversation (PRD TS-5).
   *
   * A slot, because `features/moderation` is a sibling slice this one may not
   * import, and a `ReactNode` rather than a render prop because the host is a
   * Server Component and a function is not serialisable across that boundary.
   */
  reportSlot?: ReactNode;
}) {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [optimistic, addOptimistic] = useOptimistic(messages, (state, next: Message) => [
    ...state,
    next,
  ]);
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const list = useRef<HTMLUListElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | undefined;

    /*
      Authorise the socket before joining. A join sent before the browser client
      has read its session carries no token, realtime evaluates it as `anon`,
      and the subscription is refused — the notification bell failed exactly
      this way. This thread usually mounted late enough to win the race; now it
      does not depend on winning it. `setAuth()` with no argument resolves the
      session token through the client's own callback; RLS still authorises
      every row.
    */
    void (async () => {
      await supabase.realtime.setAuth();
      if (cancelled) return;
      channel = supabase
        .channel(`conversation:${conversationId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'messages',
            filter: `conversation_id=eq.${conversationId}`,
          },
          (payload) => {
            const row = payload.new as {
              id: number;
              sender_id: string;
              body: string;
              redacted: boolean;
              created_at: string;
            };
            setMessages((prev) =>
              // The sender already has this from the action's return value.
              prev.some((m) => m.id === row.id)
                ? prev
                : [
                    ...prev,
                    {
                      id: row.id,
                      senderId: row.sender_id,
                      body: row.body,
                      redacted: row.redacted,
                      createdAt: row.created_at,
                    },
                  ],
            );
          },
        )
        .subscribe((status, err) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            console.error('[messages.realtime]', status, err?.message);
          }
        });
    })();

    return () => {
      // Torn down on unmount, or every navigation leaks a socket.
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [conversationId]);

  // Scroll the history pane, not the window. `scrollIntoView` on a sentinel
  // also scrolled the page, so opening a thread jumped past its own header.
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: reduced ? 'auto' : 'smooth' });
  }, [optimistic.length, reduced]);

  useEffect(() => {
    void markConversationRead({ conversationId });
  }, [conversationId]);

  const submit = () => {
    const body = draft.trim();
    if (!body) return;

    setError(null);
    setNotice(null);
    setDraft('');

    startTransition(async () => {
      addOptimistic({
        id: `pending-${Date.now()}`,
        senderId: viewerId,
        body,
        redacted: false,
        createdAt: new Date().toISOString(),
      });

      const result = await sendMessage({ conversationId, body });
      if (!result.ok) {
        setError(result.error.message);
        setDraft(body);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: result.data.id,
          senderId: viewerId,
          body: result.data.body,
          redacted: result.data.redacted,
          createdAt: result.data.createdAt,
        },
      ]);

      // Told immediately, not discovered later from a confused reply.
      if (result.data.redacted) {
        setNotice(
          kind === 'application'
            ? 'Contact details were removed from your message. They stay hidden in this conversation — to exchange them, send an enquiry from their request reply, and they are shared once it is accepted.'
            : 'Contact details were removed from your message. They are shared automatically once the enquiry is accepted.',
        );
      }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-border bg-surface shadow-sm">
        <div
          className={cn(
            'flex items-start gap-3 rounded-t-xl border-b px-5 py-4 text-base leading-relaxed sm:px-5',
            contactUnlocked
              ? 'border-primary/15 bg-primary-subtle'
              : 'border-border bg-surface-sunken',
          )}
        >
          {contactUnlocked ? (
            <ShieldCheck className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
          ) : (
            <EyeOff className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          )}
          <p
            className={contactUnlocked ? 'text-primary-subtle-foreground' : 'text-muted-foreground'}
          >
            {contactUnlocked ? (
              <>You can share details freely — this enquiry has been accepted.</>
            ) : (
              <>
                {/* Worded to hold in every state — pending, declined, expired, and the
                    request rail, which has no booking to accept — rather than promising
                    an acceptance that may never come. */}
                Phone numbers, emails and links are removed from these messages while contact
                details are still private. This catches the ordinary case; it is not a guarantee, so
                please do not rely on it to keep something private.
              </>
            )}
          </p>
        </div>

        <ul
          ref={list}
          className="flex h-[min(28rem,60dvh)] flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--focus-ring)] sm:px-6 [&>li:first-child]:mt-auto"
          aria-live="polite"
          aria-label={`Conversation with ${counterpartyName}`}
          // Scrollable, so it must be reachable from the keyboard (axe
          // `scrollable-region-focusable`).
          tabIndex={0}
        >
          {optimistic.length === 0 && (
            <li className="m-auto flex max-w-xs flex-col items-center gap-2 py-8 text-center text-base text-muted-foreground">
              <Send className="size-5 text-primary" aria-hidden="true" />
              No messages yet. Ask anything you need to know before deciding.
            </li>
          )}
          {optimistic.map((m) => {
            const mine = m.senderId === viewerId;
            const sending = typeof m.id === 'string' && m.id.startsWith('pending-');
            return (
              <li
                key={m.id}
                className={cn('flex flex-col gap-1', mine ? 'items-end' : 'items-start')}
              >
                <div
                  className={cn(
                    'max-w-[85%] rounded-2xl px-5 py-3.5 text-lg leading-relaxed shadow-xs sm:max-w-[75%]',
                    mine
                      ? 'rounded-ee-md bg-primary text-primary-foreground'
                      : 'rounded-es-md bg-surface-sunken text-foreground ring-1 ring-border ring-inset',
                  )}
                >
                  <p className="break-words whitespace-pre-wrap">{m.body}</p>
                </div>
                {/* Outside the bubble, in the muted token: the old in-bubble stamp
                    dimmed white-on-emerald with an alpha colour, which is opacity
                    by another name and dropped it below AA. */}
                <p className="px-1 text-sm text-muted-foreground" data-tabular>
                  {sending ? 'Sending…' : time(m.createdAt)}
                  {m.redacted && ' · contact details hidden'}
                </p>
              </li>
            );
          })}
        </ul>

        <form
          className="flex items-end gap-2 rounded-b-xl border-t border-border bg-surface-raised p-3 sm:p-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends, Shift+Enter breaks the line — the convention every
              // messaging app has trained people to expect.
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            rows={2}
            maxLength={4000}
            placeholder={`Message ${counterpartyName}`}
            aria-label="Your message"
            className="min-h-14 flex-1 resize-none text-lg"
          />
          <Button
            type="submit"
            size="icon"
            className="size-14 rounded-full"
            disabled={pending || !draft.trim()}
            aria-label="Send"
          >
            {pending ? <Loader2 className="animate-spin" /> : <Send />}
          </Button>
        </form>
      </div>

      {notice && (
        <p className="rounded-lg border border-[var(--color-warning)]/30 bg-[var(--color-warning)]/12 p-3 text-base">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-base text-[var(--danger-text)]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Enter to send · Shift + Enter for a new line
        </p>
        {/*
          Reporting is scoped to the conversation, not to a single bubble.

          PRD TS-5 asks for a report affordance on messages. Per-message controls
          would put a flag beside every line — visual noise on the surface where two
          strangers are still deciding whether to trust each other — and a report
          naming one sentence with no surrounding thread is the harder thing for a
          moderator to act on. One control, whose `subject_id` is the conversation,
          gives moderation the whole exchange; the free-text field is where the
          reporter says which message.
        */}
        {reportSlot}
      </div>
    </div>
  );
}
