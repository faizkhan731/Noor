import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils/cn';

/**
 * Base skeleton. Feature skeletons must mirror the real component's geometry
 * exactly — same radii, same line counts, same avatar size — so that streaming
 * content in causes no layout shift (CLS budget 0.02).
 *
 * Generic grey blobs are not acceptable; see docs/07 reuse rule 5.
 */
export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative overflow-hidden rounded-md bg-surface-sunken',
        // A slow sheen rather than a pulse: calmer, and it reads as "loading"
        // instead of "broken". Disabled entirely under reduced motion.
        'after:absolute after:inset-0 after:-translate-x-full after:animate-[shimmer_1.8s_infinite]',
        // A band of light rather than a band of shade: on the warm sunken
        // surface a white sweep reads as sheen, a dark one as a smudge.
        'after:bg-gradient-to-r after:from-transparent after:via-white/70 after:to-transparent',
        'dark:after:via-white/[0.06]',
        'motion-reduce:after:hidden',
        className,
      )}
      {...props}
    />
  );
}

/**
 * A paragraph placeholder: `lines` bars, the last one short, at body leading.
 * Use where the real content is prose of unknown length.
 */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn('flex flex-col gap-2.5', className)}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={cn('h-3', i === lines - 1 ? 'w-3/5' : 'w-full')} />
      ))}
    </div>
  );
}
