import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

/**
 * Tick-box and radio groups, rendered as pressable cards.
 *
 * Three rules are baked in rather than left to each caller:
 *
 *   1. **The real input is always there**, visually hidden but focusable, so the
 *      control is keyboard-operable and announces its checked state. A `<div>`
 *      with `role="checkbox"` and an `onClick` is how this normally ships, and it
 *      is unusable with a screen reader.
 *   2. **The label wraps the input**, so the whole card is the hit target with no
 *      `htmlFor`/`id` pair to get out of step.
 *   3. **Selection is shown by more than colour** — a ring plus a filled tick —
 *      because WCAG 1.4.1 does not accept hue as the sole carrier of meaning,
 *      and neither does anyone choosing a teacher on a sunlit phone.
 *
 * No `'use client'`: these are inputs, and the state lives in whichever client
 * component renders them. Server-rendered forms can use them too.
 */

export function ChoiceGroup({
  legend,
  hint,
  columns = 2,
  error,
  children,
}: {
  legend: string;
  hint?: string;
  columns?: 1 | 2 | 3;
  error?: string;
  children: ReactNode;
}) {
  const cols = { 1: 'grid-cols-1', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3' }[
    columns
  ];

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-sm font-medium text-foreground">{legend}</legend>
      {hint && <p className="-mt-1 text-xs text-muted-foreground">{hint}</p>}
      <div className={cn('grid gap-2.5', cols)}>{children}</div>
      {error && (
        <p role="alert" className="text-sm text-[var(--danger-text)]">
          {error}
        </p>
      )}
    </fieldset>
  );
}

type ChoiceProps = {
  name: string;
  value: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint?: string;
  icon?: ReactNode;
  disabled?: boolean;
};

function ChoiceCard({
  type,
  name,
  value,
  checked,
  onChange,
  label,
  hint,
  icon,
  disabled,
}: ChoiceProps & { type: 'checkbox' | 'radio' }) {
  return (
    <label
      className={cn(
        'group relative flex cursor-pointer items-start gap-3 rounded-xl border p-3.5',
        'transition-[border-color,background-color,box-shadow] duration-200',
        // The ring is the non-colour signal: it changes the silhouette of the
        // card, which survives greyscale and low contrast.
        checked
          ? 'border-primary bg-primary-subtle/60 ring-1 ring-primary'
          : 'border-border bg-surface hover:border-border-strong',
        disabled && 'pointer-events-none opacity-50',
        // The focus ring is drawn on the card, since the input itself is hidden.
        'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2',
        'has-[:focus-visible]:outline-[var(--focus-ring)]',
      )}
    >
      <input
        type={type}
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only"
      />

      <span
        aria-hidden="true"
        className={cn(
          'mt-0.5 grid size-5 shrink-0 place-items-center border transition-colors',
          type === 'radio' ? 'rounded-full' : 'rounded-[0.3rem]',
          checked
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-[var(--input-border)] bg-surface',
        )}
      >
        {checked &&
          (type === 'radio' ? (
            <span className="size-2 rounded-full bg-current" />
          ) : (
            <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor">
              <path
                d="M3 8.5 6.5 12 13 4.5"
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ))}
      </span>

      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="flex items-center gap-2 text-sm font-medium">
          {icon}
          {label}
        </span>
        {hint && <span className="text-xs leading-relaxed text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

export function CheckboxCard(props: ChoiceProps) {
  return <ChoiceCard type="checkbox" {...props} />;
}

export function RadioCard(props: ChoiceProps) {
  return <ChoiceCard type="radio" {...props} />;
}

/**
 * The compact variant: a row of pills, for facets where the options are one word
 * each and a card grid would be four times taller than the answer.
 */
export function ChipToggle({
  label,
  checked,
  onChange,
  name,
  value,
  type = 'checkbox',
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  name: string;
  value: string;
  type?: 'checkbox' | 'radio';
}) {
  return (
    <label
      className={cn(
        'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm',
        'ring-1 transition-colors ring-inset',
        checked
          ? 'bg-primary text-primary-foreground ring-primary'
          : 'bg-surface text-subtle-foreground ring-border-strong hover:bg-surface-sunken',
        'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2',
        'has-[:focus-visible]:outline-[var(--focus-ring)]',
      )}
    >
      <input
        type={type}
        name={name}
        value={value}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only"
      />
      {label}
    </label>
  );
}
