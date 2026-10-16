'use client';

import { useTheme } from 'next-themes';
import { Toaster as Sonner } from 'sonner';

/**
 * Toasts, themed against our tokens rather than sonner's defaults.
 *
 * `sonner` has been a dependency since M0 and was never mounted — every action
 * in the app reported success by re-rendering and failure by printing a
 * sentence next to the button, which works on a form and not at all on a list
 * where the button that was pressed has just scrolled away.
 *
 * Two deliberate choices:
 *
 *   · `richColors` is OFF. It ships its own red and green, neither of which is
 *     held to 4.5:1 against our surfaces, and the contrast gate would have no
 *     visibility of them. The variants below use the tokens that *are* tested.
 *   · `closeButton` is ON and the duration is generous. A toast is the only
 *     notice of a background action, and taking it away on a timer the reader
 *     did not choose is how a "your reply was sent" gets missed.
 */
export function Toaster() {
  const { resolvedTheme } = useTheme();

  return (
    <Sonner
      theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
      position="bottom-center"
      closeButton
      duration={6000}
      // Below the header (z-50) is wrong — a toast that a sticky header covers
      // is a toast nobody reads.
      className="z-[60]"
      toastOptions={{
        classNames: {
          toast:
            'group rounded-xl border border-border bg-surface text-foreground shadow-lg text-sm',
          description: 'text-muted-foreground',
          actionButton: 'bg-primary text-primary-foreground rounded-lg',
          cancelButton: 'bg-surface-sunken text-subtle-foreground rounded-lg',
          success: 'border-[var(--color-success)]/30 [&_[data-icon]]:text-[var(--success-text)]',
          error: 'border-[var(--color-danger)]/30 [&_[data-icon]]:text-[var(--danger-text)]',
        },
      }}
    />
  );
}
