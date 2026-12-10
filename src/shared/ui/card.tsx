import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils/cn';

const cardVariants = cva('relative bg-surface text-foreground', {
  variants: {
    variant: {
      /* Ivory sheet, fine gold-tinted border (--border), soft warm shadow. */
      default: 'rounded-xl border border-border bg-surface shadow-sm',
      raised: 'rounded-xl border border-border bg-surface shadow-lg',
      /** Mid-tier: a lifted panel that is not a modal. Sticky enquiry cards,
       *  the search bar, featured tiles. */
      elevated: 'rounded-xl border border-border/70 bg-surface shadow-md',
      /**
       * The signature surface: lacquered ground, carved gold hairline along the
       * edge, inner glow, notched gold corner brackets. For featured content
       * (a verified scholar, a pricing tier) — not every card in a grid.
       */
      lacquer: 'corners-gold rounded-xl border edge-gold-soft bg-surface shadow-md',
      /** Secondary highlight: a turquoise zellige-glazed edge. Sparingly. */
      zellige: 'rounded-xl border edge-zellige bg-surface shadow-sm',
      /** Pointed head — featured scholars and empty states. No border or shadow:
       *  the mask clips both, so this variant relies on fill contrast. */
      arch: 'arch-pointed',
      /** Header, filter bar and floating CTAs only — never a content card,
       *  where translucency hurts readability. */
      glass: 'glass rounded-xl border',
      flat: 'rounded-xl border border-border bg-surface',
      /** The emerald wash. For a callout that belongs to its section rather
       *  than floating above it. */
      tint: 'rounded-xl border border-primary/15 bg-tint',
      /**
       * Deep emerald. Remaps every semantic token inside it (see surface-ink in
       * globals.css), so buttons, badges and text inside need no variant of
       * their own. One per view at most — it is a statement, not a container.
       */
      ink: 'rounded-xl border border-[var(--ink-border)] surface-ink shadow-lg',
    },
    /**
     * Hover behaviour. Both lift 4px and step the shadow up; `true` (the
     * original) adds the gold edge and gold glow, `subtle` stays neutral. Use
     * `subtle` for dense grids, where twelve gold glows read as noise.
     *
     * The lift moves `translate`, not `transform`, so it composes with the
     * entrance animations rather than being overridden by them.
     */
    interactive: {
      true: 'lift-gold',
      subtle: 'lift',
      false: '',
    },
    /**
     * A gold edge. Recolours the card's existing border rather than drawing a
     * ring with box-shadow, which would collide with the variant's own shadow —
     * two box-shadow utilities on one element do not compose.
     *
     * `hover` brings the edge in only on hover and keyboard focus within.
     *
     * Has no effect on `variant="arch"`, which has no border to recolour (the
     * mask clips it). That surface uses <Arch bordered> instead.
     */
    /** Adds the four inset gold corner brackets to any variant. */
    corners: {
      true: 'corners-gold',
      false: '',
    },
    /** A gold keystone tab on the top edge — the arch detail. One per view. */
    notch: {
      true: 'notch-gold',
      false: '',
    },
    frame: {
      gold: 'edge-gold',
      hover: 'transition-[border-color] duration-300 focus-within:edge-gold hover:edge-gold',
      none: '',
    },
  },
  defaultVariants: {
    variant: 'default',
    interactive: false,
    frame: 'none',
    corners: false,
    notch: false,
  },
});

export type CardProps = ComponentProps<'div'> & VariantProps<typeof cardVariants>;

export function Card({
  className,
  variant,
  interactive,
  frame,
  corners,
  notch,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(cardVariants({ variant, interactive, frame, corners, notch }), className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-1.5 p-6 pb-0', className)} {...props} />;
}

export function CardTitle({ className, ...props }: ComponentProps<'h3'>) {
  return (
    <h3
      className={cn('font-display text-xl leading-tight tracking-[-0.01em]', className)}
      {...props}
    />
  );
}

/**
 * The gold eyebrow inside a card — "Step 1", "Featured", a category. The card
 * equivalent of a section's overline, so cards stop inventing their own.
 */
export function CardEyebrow({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('type-overline', className)} {...props} />;
}

export function CardDescription({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-sm text-muted-foreground', className)} {...props} />;
}

export function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('p-6', className)} {...props} />;
}

export function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex items-center gap-3 p-6 pt-0', className)} {...props} />;
}

/**
 * The icon tile that heads a feature or step card: a rounded square in the
 * primary wash. Pass a lucide icon as the child; it is sized for you.
 */
export function CardIcon({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-12 shrink-0 place-items-center rounded-lg bg-primary-subtle text-primary-subtle-foreground',
        'ring-1 ring-[var(--carve-line)] ring-inset [&_svg]:size-5',
        className,
      )}
      {...props}
    />
  );
}
