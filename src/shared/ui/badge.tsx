import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full font-medium whitespace-nowrap ring-1 ring-inset [&>svg]:shrink-0',
  {
    variants: {
      variant: {
        neutral: 'bg-surface-sunken text-subtle-foreground ring-border',
        primary: 'bg-primary-subtle text-primary-subtle-foreground ring-primary/20',
        gold: 'bg-[var(--accent-subtle)] text-[var(--accent-on-subtle)] ring-[var(--gold-hairline)]',
        /** Secondary highlight — a pale zellige glaze with deep-lapis text. */
        zellige:
          'bg-[oklch(0.95_0.03_205)] text-[var(--color-zellige-700)] ring-[var(--zellige-line)]',
        outline: 'bg-transparent text-subtle-foreground ring-border-strong',
        // Status text uses the *-text tokens (AA); the raw ramp tints the fill.
        success:
          'bg-[var(--color-success)]/12 text-[var(--success-text)] ring-[var(--color-success)]/25',
        warning:
          'bg-[var(--color-warning)]/15 text-[var(--color-gold-800)] ring-[var(--color-warning)]/30',
        danger:
          'bg-[var(--color-danger)]/12 text-[var(--danger-text)] ring-[var(--color-danger)]/25',
      },
      size: {
        sm: 'px-2 py-0.5 text-[0.6875rem] [&>svg]:size-3',
        md: 'px-2.5 py-0.5 text-xs [&>svg]:size-3.5',
        lg: 'gap-1.5 px-3 py-1 text-sm [&>svg]:size-4',
      },
      /**
       * A leading status dot in the badge's own colour. Decorative: the label
       * carries the meaning, so colour is never the only signal.
       */
      dot: {
        true: "before:size-1.5 before:rounded-full before:bg-current before:content-['']",
        false: '',
      },
    },
    defaultVariants: { variant: 'neutral', size: 'md', dot: false },
  },
);

export type BadgeProps = ComponentProps<'span'> & VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, size, dot, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant, size, dot }), className)} {...props} />;
}

/**
 * A pressable pill: popular searches, quick filters, related links. Not a
 * Badge — a badge states something, a chip goes somewhere. Use `asChild` with
 * a `<Link>`; for a toggle inside a form use `ChipToggle` from choice-group.
 */
const chipVariants = cva(
  [
    'inline-flex items-center gap-1.5 rounded-full border text-sm font-medium whitespace-nowrap',
    'transition-[color,background-color,border-color,box-shadow,scale] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
    'active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]',
    "[&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-3.5",
  ],
  {
    variants: {
      variant: {
        default:
          'border-[var(--carve-line)] bg-surface text-subtle-foreground shadow-xs hover:border-[var(--gold-hairline)] hover:bg-primary-subtle hover:text-primary-subtle-foreground',
        /** On a tinted or ink band, where a white pill would glare. */
        quiet:
          'border-border bg-transparent text-subtle-foreground hover:border-primary/40 hover:bg-primary-subtle hover:text-primary-subtle-foreground',
        active: 'border-primary bg-primary text-primary-foreground shadow-xs',
      },
      size: {
        /* All three clear a 44px hit area (WCAG 2.5.8 AAA / design brief): the
         pill stays visually compact via a transparent pseudo-element would be
         over-engineering, so the heights are simply the targets. */
        sm: 'min-h-11 px-4 text-sm',
        md: 'min-h-12 px-5 text-base',
        lg: 'min-h-14 px-6 text-lg',
      },
    },
    defaultVariants: { variant: 'default', size: 'md' },
  },
);

export type ChipProps = ComponentProps<'button'> &
  VariantProps<typeof chipVariants> & { asChild?: boolean };

export function Chip({ className, variant, size, asChild = false, ...props }: ChipProps) {
  const Comp = asChild ? Slot : 'button';
  return <Comp className={cn(chipVariants({ variant, size }), className)} {...props} />;
}

export { badgeVariants, chipVariants };
