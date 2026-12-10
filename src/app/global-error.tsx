'use client';

import { useEffect } from 'react';

/**
 * The last line of defence: a failure in the root layout itself.
 *
 * This file replaces the whole document, so it must bring its own `<html>` and
 * `<body>`. Three consequences, all of them the reason nothing is imported here:
 *
 *  - **`globals.css` is not loaded.** Next's own docs are explicit that
 *    `global-error` renders its own document and does not include global styles,
 *    so every design token, every utility class and every font variable is
 *    absent. A class name here would style nothing.
 *  - **`next-themes` never ran**, so there is no `.dark` class on `<html>` to
 *    read. Light ivory is the only theme the site presents (ADR-012), so its
 *    colours are written in directly rather than chosen by `prefers-color-scheme`.
 *  - **`metadata` is not supported** in a Client Component, so the document title
 *    is set with React's `<title>`.
 *
 * The colours are therefore literal, and are the same OKLCH values the token file
 * uses for the light theme's `--background` / `--foreground`. They are duplicated on
 * purpose: a global error boundary that depends on the stylesheet is a boundary
 * that fails in exactly the situation it exists for.
 */
const CSS = `
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 2rem 1.5rem;
    background: oklch(0.976 0.007 124);
    color: oklch(0.24 0.034 165);
    font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif;
    line-height: 1.6;
    -webkit-font-smoothing: antialiased;
  }
  .noor-ge { max-width: 34rem; text-align: center; }
  .noor-ge h1 {
    margin: 0 0 0.75rem;
    font-family: ui-serif, Georgia, 'Times New Roman', serif;
    font-size: clamp(1.75rem, 5vw, 2.5rem);
    font-weight: 600;
    letter-spacing: -0.02em;
  }
  .noor-ge p { margin: 0 0 1rem; color: oklch(0.454 0.025 165); }
  .noor-ge .noor-ge-actions {
    display: flex; flex-wrap: wrap; gap: 0.75rem; justify-content: center; margin-top: 1.5rem;
  }
  .noor-ge a, .noor-ge button {
    display: inline-flex; align-items: center; justify-content: center;
    min-height: 3.5rem; padding: 0 1.75rem; border-radius: 0.875rem;
    font: inherit; font-weight: 500; font-size: 1.125rem; cursor: pointer;
    text-decoration: none;
  }
  .noor-ge button {
    background: oklch(0.469 0.097 164); color: oklch(1 0 0); border: 1px solid transparent;
  }
  .noor-ge a {
    background: transparent; color: inherit; border: 1px solid oklch(0.63 0.025 158);
  }
  .noor-ge :focus-visible { outline: 2px solid oklch(0.533 0.108 164); outline-offset: 2px; }
  .noor-ge code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8125rem; }
  .noor-ge .noor-ge-ref { margin-top: 1.5rem; font-size: 0.75rem; color: oklch(0.454 0.025 165); }

  @media (prefers-reduced-motion: reduce) {
    * { animation: none !important; transition: none !important; }
  }
`;

export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error('[error boundary: global]', error);
  }, [error]);

  return (
    <html lang="en" dir="ltr">
      <body>
        <title>Something went wrong · Noor</title>
        <style>{CSS}</style>
        <main className="noor-ge">
          <h1>Noor is temporarily unavailable</h1>
          <p>
            Something failed before the page could be built. This is on us, and nothing you had
            already saved has been affected.
          </p>
          <p>If it happens again, please tell us and quote the reference below.</p>

          <div className="noor-ge-actions">
            <button type="button" onClick={() => unstable_retry()}>
              Try again
            </button>
            {/*
              A plain anchor, not next/link, and the lint rule is silenced with
              intent rather than satisfied. This boundary replaces the document
              because the root layout failed, so the client router is part of what
              may be broken; a full document load is the one navigation guaranteed
              to work from here. It is also what Next's own `global-error` example
              does, for the same reason.
            */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/">Go to the home page</a>
          </div>

          {error.digest && (
            <p className="noor-ge-ref">
              Reference <code>{error.digest}</code>
            </p>
          )}
        </main>
      </body>
    </html>
  );
}
