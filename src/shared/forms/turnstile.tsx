'use client';

import { useEffect, useId, useRef } from 'react';

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          callback: (token: string) => void;
          'error-callback'?: () => void;
          'expired-callback'?: () => void;
          theme?: 'auto' | 'light' | 'dark';
          appearance?: 'always' | 'execute' | 'interaction-only';
        },
      ) => string;
      remove: (widgetId: string) => void;
      reset: (widgetId: string) => void;
    };
  }
}

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** One script tag per document, however many widgets mount. */
let scriptPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.turnstile) return Promise.resolve();

  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('turnstile script failed')));
      return;
    }
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('turnstile script failed'));
    document.head.appendChild(script);
  });

  return scriptPromise;
}

/**
 * The Cloudflare Turnstile challenge.
 *
 * Lives in `shared/forms/`, not in `features/auth/`, because it is needed by every
 * `auth: 'public'` write and a feature may not import from a sibling feature. It
 * started life beside the login form because sign-in was the only public write
 * that existed; the contact form is the second, and one bot check shared is better
 * than two that drift.
 *
 * The server half of this has existed since M3 and **fails closed**: with a
 * secret configured and no token supplied, every public write is rejected. So
 * until this component existed, a correctly configured production deployment
 * would have refused every sign-in attempt — the bot check was not missing, it
 * was total. That made rendering the widget a launch blocker rather than a nice
 * finishing touch.
 *
 * Renders nothing when `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is unset. That is the
 * local-development case, where `verifyTurnstile` skips with a warning, and it
 * keeps the app runnable by anyone who clones it without a Cloudflare account.
 *
 * `render=explicit` rather than Cloudflare's auto-render: auto-render scans the
 * document for `.cf-turnstile` on script load, which races React's hydration and
 * silently no-ops when the form mounts a moment later.
 */
export function Turnstile({
  onToken,
  resetSignal = 0,
  className,
}: {
  onToken: (token: string | null) => void;
  /**
   * Bump to issue a fresh challenge.
   *
   * A Turnstile token is **single use**. Without this, "send a new code" would
   * re-submit the token the first send already consumed, and the server would
   * reject a resend that looks identical to the request that just worked.
   */
  resetSignal?: number;
  className?: string;
}) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const id = useId();

  // The callback identity changes on every parent render; a ref keeps it out of
  // the effect's dependencies below, so the widget is not torn down and
  // re-created (which would reset the challenge) on each keystroke in the form.
  // Assigned in an effect, not during render — a ref written during render is
  // not safe under concurrent rendering, and React's lint says so.
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!siteKey || !container.current) return;

    let cancelled = false;
    const el = container.current;

    void loadScript()
      .then(() => {
        if (cancelled || !window.turnstile) return;
        widgetId.current = window.turnstile.render(el, {
          sitekey: siteKey,
          theme: 'light',
          callback: (token) => onTokenRef.current(token),
          // A token is single-use and expires. Clearing it on both events means
          // the form disables its submit rather than sending something stale
          // that the server would reject with a confusing message.
          'expired-callback': () => onTokenRef.current(null),
          'error-callback': () => onTokenRef.current(null),
        });
      })
      .catch(() => {
        // Cloudflare unreachable. `verifyTurnstile` already allows the request
        // when its own call to Cloudflare fails, so an outage degrades the bot
        // check rather than taking sign-in down with it.
        onTokenRef.current(null);
      });

    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile) {
        window.turnstile.remove(widgetId.current);
        widgetId.current = null;
      }
    };
  }, [siteKey]);

  useEffect(() => {
    // Skips the initial render: there is nothing to reset before the first solve.
    if (resetSignal === 0 || !widgetId.current || !window.turnstile) return;
    window.turnstile.reset(widgetId.current);
    onTokenRef.current(null);
  }, [resetSignal]);

  if (!siteKey) return null;

  return <div ref={container} id={`turnstile-${id}`} className={className} />;
}
