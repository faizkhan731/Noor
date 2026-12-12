import Image from 'next/image';

import { cn } from '@/lib/utils/cn';
import { Arch } from '@/shared/islamic/arch';

/**
 * Arch-framed portrait, falling back to a silhouette in the house geometry.
 *
 * Many scholars will not upload a photograph, so the fallback is designed, not
 * an afterthought: a gold head-and-shoulders on emerald inside the pointed
 * arch, rather than a grey person-icon that reads as an incomplete profile.
 *
 * The frame is three nested arches — a gold hairline, a mat in the surface
 * colour, then the portrait — the way a miniature is mounted. Each layer is its
 * own mask rather than a border, because a mask clips `border` and `box-shadow`
 * (docs/06 §4); nesting is what lets the gold follow the pointed head exactly.
 * `className` sizes the outer box, as before, so every call site is unchanged.
 */
export function MonogramAvatar({
  src,
  className,
  sizes = '96px',
  priority = false,
}: {
  /** Kept so call sites read naturally; the silhouette needs no name. */
  name?: string;
  src?: string | null;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  // The placeholder portrait (ADR-013): a plain head-and-shoulders silhouette in
  // the arch, used whenever a scholar has not uploaded a photograph. It is a
  // silhouette, never a stock face, so nothing here can be mistaken for the
  // person. A real photograph replaces it automatically and keeps the mounted
  // three-arch frame so a face is not cropped by a thick border. The name sits
  // beside the avatar everywhere it is used, so the image is decorative.
  if (!src) {
    return (
      <Arch
        className={cn(
          'relative shrink-0 bg-[linear-gradient(170deg,var(--color-emerald-600),var(--color-emerald-700))]',
          className,
        )}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 100 120"
          preserveAspectRatio="xMidYMax slice"
          className="absolute inset-0 h-full w-full"
        >
          <circle cx="50" cy="52" r="19" fill="var(--color-gold-400)" />
          <path
            d="M12 120c0-27 17-42 38-42s38 15 38 42z"
            fill="var(--color-gold-400)"
            fillOpacity="0.85"
          />
        </svg>
      </Arch>
    );
  }

  return (
    <Arch className={cn('shrink-0 bg-[var(--ornament-gold-line)] p-[1.5px]', className)}>
      <Arch className="h-full w-full bg-surface p-[3px]">
        <Arch className="@container h-full w-full bg-primary-subtle">
          <Image
            src={src}
            alt=""
            fill
            sizes={sizes}
            quality={90}
            priority={priority}
            className="object-cover"
          />
        </Arch>
      </Arch>
    </Arch>
  );
}
