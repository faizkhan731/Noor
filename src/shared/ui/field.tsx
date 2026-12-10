import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils/cn';

const base =
  'w-full rounded-lg bg-surface text-foreground placeholder:text-muted-foreground border border-[var(--input-border)] ' +
  'px-4 h-12 text-base shadow-xs transition-[border-color,box-shadow,background-color] duration-200 ' +
  'hover:border-[var(--gold-hairline)] focus-visible:border-[var(--focus-ring)] ' +
  // --focus-ring, not a ramp step: it is theme-aware and is the value the
  // contrast gate measures. emerald-500 was 3.05:1 on the sunken panel.
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] ' +
  // Invalid is signalled by the border *and* by the error text FieldError
  // renders — colour is never the only carrier (WCAG 1.4.1).
  'aria-[invalid=true]:border-[var(--color-danger)] ' +
  'disabled:opacity-50 disabled:pointer-events-none';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(base, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea className={cn(base, 'h-auto min-h-32 py-3 leading-relaxed', className)} {...props} />
  );
}

/**
 * Native <select>. A custom listbox would need JS to open, which would break the
 * hero search before hydration — and the hero search is the single most
 * important control on the site.
 */
export function Select({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        base,
        'cursor-pointer appearance-none bg-[length:1.25rem] bg-[right_0.75rem_center] bg-no-repeat pe-10',
        "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23506157' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")]",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Label({ className, ...props }: ComponentProps<'label'>) {
  return <label className={cn('text-sm font-medium text-foreground', className)} {...props} />;
}

/** Supporting text under a control. Link it with `aria-describedby`. */
export function FieldHint({ className, ...props }: ComponentProps<'p'>) {
  return (
    <p className={cn('text-xs leading-relaxed text-muted-foreground', className)} {...props} />
  );
}

/**
 * A control's error. `role="alert"` so it is announced when it appears; link it
 * to the control with `aria-describedby` and set `aria-invalid` on the control,
 * which also turns its border red.
 */
export function FieldError({ className, ...props }: ComponentProps<'p'>) {
  return (
    <p role="alert" className={cn('text-sm text-[var(--danger-text)]', className)} {...props} />
  );
}

/** Label, control, hint and error stacked at the house spacing. */
export function FieldGroup({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-2', className)} {...props} />;
}
