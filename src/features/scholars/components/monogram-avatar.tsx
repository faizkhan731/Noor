import Image from 'next/image';

import { getInitials } from '@/lib/format/name';
import { cn } from '@/lib/utils/cn';
import { Arch } from '@/shared/islamic/arch';

/**
 * Arch-framed portrait, falling back to a monogram over geometry.
 *
 * The fallback is a deliberate product decision, not a placeholder: many
 * scholars will not upload a photograph, and a generic grey person-icon reads
 * as an incomplete or untrustworthy profile. A monogram in the house geometry
 * reads as intentional.
 *
 * The frame is three nested arches — a gold hairline, a mat in the surface
 * colour, then the portrait — the way a miniature is mounted. Each layer is its
 * own mask rather than a border, because a mask clips `border` and `box-shadow`
 * (docs/06 §4); nesting is what lets the gold follow the pointed head exactly.
 * `className` sizes the outer box, as before, so every call site is unchanged.
 */
export function MonogramAvatar({
  name,
  src,
  className,
  sizes = '96px',
  priority = false,
}: {
  name: string;
  src?: string | null;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  // Honorifics are stripped first — otherwise every Hafiz monograms to "H…".
  const initials = getInitials(name);

  // The v3 avatar (ADR-013): a solid emerald pointed arch with gold initials.
  // A real photograph keeps the mounted three-arch frame so a face is not
  // cropped by a thick border.
  if (!src) {
    return (
      <Arch
        className={cn(
          'relative shrink-0 bg-[linear-gradient(170deg,var(--color-emerald-600),var(--color-emerald-700))]',
          className,
        )}
      >
        <span className="@container absolute inset-0 flex items-end justify-center pb-[14%]">
          <span
            aria-hidden="true"
            className="font-display text-[clamp(1.25rem,32cqw,3.5rem)] leading-none font-medium text-[var(--color-gold-400)]"
          >
            {initials}
          </span>
        </span>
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
