'use client';

import Link from 'next/link';
import { SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { Button } from '@/shared/ui/button';

/**
 * Bottom sheet holding the same <FilterPanel> the desktop sidebar renders.
 *
 * The panel itself is server-rendered and passed in as children, so there is
 * exactly one filter implementation — a separate mobile copy is how the two
 * drift apart and one of them quietly stops applying a filter.
 *
 * Filters apply as they are ticked (the panel's <AutoSubmit>), so the footer
 * button carries the live result count: the visitor watches "Show 8 results"
 * become "Show 3 results" and knows each tick landed without closing the sheet.
 */
export function MobileFilterSheet({
  children,
  activeCount,
  total,
  clearHref,
}: {
  children: ReactNode;
  activeCount: number;
  /** Results for the current filters — the footer button's label. */
  total?: number;
  /** Where "Clear all" goes; omitted, the link is not shown. */
  clearHref?: string;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    // Focus moves into the dialog on open and back to the trigger on close —
    // otherwise a keyboard user opens the sheet and is still tabbing through
    // the page behind it.
    close.current?.focus();
    const returnTo = trigger.current;
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      returnTo?.focus();
    };
  }, [open]);

  const showLabel =
    total === undefined ? 'Show results' : `Show ${total} ${total === 1 ? 'result' : 'results'}`;

  return (
    <div className="lg:hidden">
      <Button
        ref={trigger}
        type="button"
        variant="neutral"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <SlidersHorizontal aria-hidden="true" />
        Filters
        {activeCount > 0 && (
          <span className="ms-0.5 grid size-5 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
            {activeCount}
            <span className="sr-only"> active</span>
          </span>
        )}
      </Button>

      {open && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <button
            type="button"
            aria-label="Close filters"
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-overlay backdrop-blur-sm"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="filter-sheet-title"
            className="relative flex max-h-[88dvh] enter-fade-up flex-col rounded-t-2xl border-t border-[var(--ornament-gold-line)] bg-surface shadow-2xl"
          >
            {/* The grabber is a visual affordance only; dismissal is the close
                button, the scrim and Escape. */}
            <span
              aria-hidden="true"
              className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-border-strong"
            />
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 pt-2 pb-3">
              <h2
                id="filter-sheet-title"
                className="flex items-center gap-2 font-display text-xl text-heading"
              >
                Filters
                {activeCount > 0 && (
                  <span className="font-sans text-sm font-normal text-muted-foreground">
                    · {activeCount} active
                  </span>
                )}
              </h2>
              <div className="flex items-center gap-1">
                {clearHref && activeCount > 0 && (
                  <Button asChild variant="ghost" size="md">
                    <Link href={clearHref} scroll={false}>
                      Clear all
                    </Link>
                  </Button>
                )}
                <button
                  ref={close}
                  type="button"
                  onClick={() => setOpen(false)}
                  className="grid size-11 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-sunken hover:text-foreground"
                >
                  <X className="size-5" aria-hidden="true" />
                  <span className="sr-only">Close filters</span>
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1">
              {children}
            </div>

            <div className="shrink-0 border-t border-border bg-surface px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <Button size="lg" className="w-full" onClick={() => setOpen(false)}>
                {showLabel}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
