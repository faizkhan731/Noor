import Image from 'next/image';

import { getInitials } from '@/lib/format/name';
import { cn } from '@/lib/utils/cn';
import { Arch } from '@/shared/islamic/arch';
import { GeometricPattern } from '@/shared/islamic/geometric-pattern';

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

  return (
    <Arch className={cn('shrink-0 bg-[var(--ornament-gold-line)] p-[1.5px]', className)}>
      <Arch className="h-full w-full bg-surface p-[3px]">
        <Arch className="@container h-full w-full bg-primary-subtle">
          {src ? (
            <Image
              src={src}
              alt=""
              fill
              sizes={sizes}
              quality={90}
              priority={priority}
              className="object-cover"
            />
          ) : (
            <>
              <GeometricPattern motif="rosette8" scale={44} tone="ink" />
              <span
                aria-hidden="true"
                className="absolute inset-0 grid place-items-center pt-[14%] font-display text-[clamp(1rem,34cqw,3.25rem)] leading-none font-medium tracking-wide text-primary-subtle-foreground"
              >
                {initials}
              </span>
            </>
          )}
        </Arch>
      </Arch>
    </Arch>
  );
}
