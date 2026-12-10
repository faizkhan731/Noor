import Image from 'next/image';

import { cn } from '@/lib/utils/cn';

type PhotoCardProps = {
  /** Defaults to the Kaaba photograph (1280x855). */
  src?: string;
  alt: string;
  /** Arabic caption, set in Amiri gold. */
  arabic: string;
  /** English caption, set in the display face. */
  english: string;
  /** Intrinsic size; only the ratio matters. */
  width?: number;
  height?: number;
  priority?: boolean;
  objectPosition?: string;
  sizes?: string;
  className?: string;
};

/**
 * The landscape photo card (ADR-013): a rounded photograph with an Arabic and
 * English caption over a green-to-transparent scrim. Rounded 24px, clipped by
 * its own overflow-hidden (it has no focusable children, so no ring is cut).
 * Caption colours are literal ramp steps over a dark scrim — the scrim, not the
 * theme, is the ground — measured by eye at >= 7:1 for white and decorative for
 * the gold Arabic, which is repeated by the English caption.
 */
export function PhotoCard({
  src = '/images/makkah-kaaba.jpg',
  alt,
  arabic,
  english,
  width = 1280,
  height = 855,
  priority = false,
  objectPosition = '50% 50%',
  sizes = '(min-width: 1024px) 560px, 100vw',
  className,
}: PhotoCardProps) {
  return (
    <figure
      className={cn('relative m-0 w-full overflow-hidden rounded-3xl bg-[var(--ink-deep)]', className)}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      <Image
        src={src}
        alt={alt}
        fill
        priority={priority}
        sizes={sizes}
        className="object-cover"
        style={{ objectPosition }}
      />
      <figcaption className="absolute inset-x-0 bottom-0 flex flex-wrap items-baseline gap-x-3 bg-gradient-to-t from-[var(--ink-deep)] via-[var(--ink-deep)]/80 to-transparent px-6 pt-12 pb-5 text-white">
        <span lang="ar" dir="rtl" className="font-arabic text-2xl text-[var(--color-gold-400)]">
          {arabic}
        </span>
        <span className="font-display text-xl">{english}</span>
      </figcaption>
    </figure>
  );
}
