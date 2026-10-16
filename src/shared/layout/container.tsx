import type { ComponentProps, ElementType } from 'react';

import { cn } from '@/lib/utils/cn';

const WIDTHS = {
  prose: 'max-w-3xl',
  content: 'max-w-5xl',
  default: 'max-w-7xl',
  wide: 'max-w-[88rem]',
} as const;

type ContainerProps = ComponentProps<'div'> & {
  width?: keyof typeof WIDTHS;
  as?: ElementType;
};

/**
 * Horizontal rhythm. Padding uses logical properties (ps/pe) so that an RTL
 * locale needs no layout changes later — see docs/05 D9.
 */
export function Container({
  className,
  width = 'default',
  as: Tag = 'div',
  ...props
}: ContainerProps) {
  return (
    <Tag
      className={cn('mx-auto w-full ps-5 pe-5 sm:ps-8 sm:pe-8', WIDTHS[width], className)}
      {...props}
    />
  );
}
