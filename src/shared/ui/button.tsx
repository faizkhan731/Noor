import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils/cn';

const buttonVariants = cva(
  // Every micro-interaction lives here in CSS rather than in JS: transforms and
  // shadows run on the compositor, and the button stays a server component.
  [
    'inline-flex shrink-0 items-center justify-center gap-2.5 rounded-lg whitespace-nowrap',
    'font-semibold',
    'transition-[color,background-color,border-color,box-shadow,scale] duration-200',
    'ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97]',
    'disabled:pointer-events-none disabled:opacity-50',
    // The semantic token, never a ramp step: --focus-ring flips with the theme
    // (emerald-600 on ivory / emerald-300 on ink) and is the value
    // tests/unit/contrast.test.ts measures against every surface a ring lands on.
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]',
    "[&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4",
    // A trailing arrow nudges toward where the button goes. Only icons marked
    // `data-icon="trailing"` move, so a leading icon never drifts.
    '[&_svg[data-icon=trailing]]:transition-transform [&_svg[data-icon=trailing]]:duration-300',
    'hover:[&_svg[data-icon=trailing]]:translate-x-0.5 rtl:hover:[&_svg[data-icon=trailing]]:-translate-x-0.5',
    'motion-reduce:transition-none motion-reduce:active:scale-100',
  ],
  {
    variants: {
      variant: {
        /* Filled buttons carry depth (a lit top edge plus a soft drop, one
           composite shadow — see btn-depth) and a sheen that sweeps across on
           hover. The sheen is painted under the label, never over it. */
        primary:
          // The gradient mixes toward white from --primary itself, so the same
          // class is right on ivory (deep emerald) and inside surface-ink, where
          // --primary is remapped to a light emerald with dark ink.
          'sheen bg-primary bg-[image:linear-gradient(180deg,color-mix(in_oklch,var(--primary),white_14%)_-20%,var(--primary)_90%)] text-primary-foreground btn-depth hover:bg-primary-hover hover:bg-[image:linear-gradient(180deg,color-mix(in_oklch,var(--primary-hover),white_12%)_-20%,var(--primary-hover)_90%)]',
        secondary:
          'bg-primary-subtle text-primary-subtle-foreground shadow-xs hover:bg-primary-subtle/70',
        outline:
          'border-2 border-primary text-primary bg-transparent hover:bg-primary-subtle',
        /** The neutral bordered button (form-adjacent actions). */
        neutral:
          'border border-[var(--input-border)] bg-surface text-foreground shadow-xs hover:border-[var(--gold-hairline)] hover:bg-surface-sunken',
        /** A gold hairline-ruled button: secondary action beside a gold CTA. */
        hairline:
          'border border-[var(--gold-hairline)] bg-transparent text-[var(--accent-text)] hover:bg-accent-subtle',
        ghost: 'text-foreground hover:bg-surface-sunken',
        /**
         * Gold is the one gold *surface* per view (ADR-007).
         * Dark ink on gold, not white: gold-600 sits at L≈0.68, so white text on
         * it is ~1.9:1 and fails AA outright. Dark ink also reads as gold leaf,
         * which is the reference we actually want.
         */
        gold: 'sheen bg-[var(--color-gold-500)] bg-[image:linear-gradient(180deg,var(--color-gold-300)_-30%,var(--color-gold-500)_85%)] text-[var(--color-emerald-950)] btn-depth-gold hover:bg-[var(--color-gold-400)]',
        destructive:
          'bg-[var(--danger-text)] text-white btn-depth hover:bg-[color-mix(in_oklch,var(--danger-text),black_12%)]',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        /* Design v3 (ADR-013): 56px is the standard target, 48px the compact one.
           `sm` is the compact size; nothing is smaller than 44px. */
        sm: 'min-h-12 px-5 text-base',
        md: 'min-h-14 px-7 text-lg',
        lg: 'min-h-14 px-7 text-lg',
        /** Hero and CTA-band actions. One per view, beside its secondary. */
        xl: 'min-h-14 px-8 text-lg',
        icon: 'size-14',
        'icon-sm': 'size-12',
      },
      /** Pill-shaped. For hero and CTA actions; forms keep the default radius. */
      shape: {
        default: '',
        pill: 'rounded-full',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md', shape: 'default' },
  },
);

export type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({
  className,
  variant,
  size,
  shape,
  asChild = false,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  return <Comp className={cn(buttonVariants({ variant, size, shape }), className)} {...props} />;
}

export { buttonVariants };
