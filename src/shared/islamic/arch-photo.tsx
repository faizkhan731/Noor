import Image from 'next/image';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

type ArchPhotoProps = {
  src: string;
  /** Describe the photograph. Pass `''` only if it is purely decorative. */
  alt: string;
  /** Intrinsic pixel size; only the ratio is used to shape the frame. Defaults to the Madinah photo's 960x1413. */
  width?: number;
  height?: number;
  priority?: boolean;
  /** CSS object-position, e.g. `'50% 62%'`. */
  objectPosition?: string;
  /** next/image `sizes`. Default suits a ~460px hero column. */
  sizes?: string;
  /** Overlay content (a caption), positioned inside the arch. */
  children?: ReactNode;
  className?: string;
};

/**
 * The pointed-arch photo frame (ADR-013): the photograph is clipped to the
 * design's polygon arch (`arch-photo`) and a thin gold arch outline is drawn
 * over it, inset 12px *inside* the box. Nothing extends past the box, so it is
 * overflow-safe at 412px; the box itself is `w-full` with an aspect ratio, so
 * the caller only sets a max-width.
 *
 * `Arch` masks, this draws and clips its own image — never wrap a focusable hero
 * in it, the clip would cut a focus ring.
 */
export function ArchPhoto({
  src,
  alt,
  width = 960,
  height = 1413,
  priority = false,
  objectPosition = '50% 62%',
  sizes = '(min-width: 1024px) 460px, (min-width: 640px) 50vw, 90vw',
  children,
  className,
}: ArchPhotoProps) {
  return (
    <div
      className={cn('relative w-full max-w-full', className)}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      <div className="absolute inset-0 overflow-hidden bg-[var(--ink-deep)] arch-photo">
        <Image
          src={src}
          alt={alt}
          fill
          priority={priority}
          sizes={sizes}
          className="object-cover"
          style={{ objectPosition }}
        />
        {children}
      </div>
      <svg
        aria-hidden="true"
        data-decorative
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-3 size-[calc(100%-1.5rem)]"
      >
        <path
          d="M0 100V46C0 33 3 33 10 22 22 12 36 5 50 0 64 5 78 12 90 22c7 11 10 11 10 24v54"
          fill="none"
          stroke="var(--color-gold-400)"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}
