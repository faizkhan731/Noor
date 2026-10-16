import type { CSSProperties, ElementType, ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

type EnterProps = {
  children: ReactNode;
  /**
   * Position in the entrance sequence. Each step is 80ms later than the last,
   * so `0, 1, 2` on an overline, a headline and a lede reads as one gesture.
   */
  step?: number;
  /**
   * The headline — or anything else that could be the LCP element. Moves but
   * never fades: an element at `opacity: 0` is not painted, so fading it would
   * defer Largest Contentful Paint by the length of the animation.
   */
  lcp?: boolean;
  as?: ElementType;
  className?: string;
  id?: string;
};

/**
 * Entrance on page load, for heroes and page headers.
 *
 * Deliberately **not** a client component. This is a class and a custom
 * property: the browser runs the animation from the first paint, with no
 * dependency on hydration, so it cannot strand a hero invisible the way an
 * un-hydrated `opacity: 0` would — and the page stays a server component.
 * Reduced motion is handled in the utility itself (and by the global brake in
 * globals.css), so the content simply appears.
 *
 * For content further down the page, use `reveal-on-scroll` or `<Reveal>`.
 */
export function Enter({
  children,
  step = 0,
  lcp = false,
  as: Tag = 'div',
  className,
  id,
}: EnterProps) {
  return (
    <Tag
      id={id}
      className={cn(lcp ? 'enter-rise' : 'enter-fade-up', className)}
      style={{ '--enter-step': step } as CSSProperties}
    >
      {children}
    </Tag>
  );
}
