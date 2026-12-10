import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';
import { Badge } from '@/shared/ui/badge';

/*
 * Small presentational pieces shared by the admin routes (design v3): a count
 * as a Fraunces gold numeral, a status as words plus an icon, and a scroll box
 * for tables. Server-safe; no state, no motion, no new colour.
 */

/** A static figure: gold Fraunces numeral over a label. Not a CountUp, so it can never stay hidden. */
export function Figure({
  icon,
  value,
  label,
  sub,
  muted = false,
}: {
  icon: ReactNode;
  value: number;
  label: string;
  sub?: ReactNode;
  muted?: boolean;
}) {
  return (
    <div className="flex h-full flex-col gap-3 rounded-xl border border-border bg-surface p-5 shadow-xs">
      <div className="flex items-center gap-2.5 text-subtle-foreground [&_svg]:size-5 [&_svg]:text-primary">
        <span aria-hidden="true">{icon}</span>
        <p className="text-base font-medium">{label}</p>
      </div>
      <p className={cn('type-numeral text-5xl', muted && 'text-muted-foreground')} data-tabular>
        {value}
      </p>
      {sub && <p className="text-base text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function FigureSkeletonBox() {
  return <div aria-hidden="true" className="h-36 rounded-xl border border-border bg-surface" />;
}

type Tone = 'ok' | 'wait' | 'bad' | 'neutral';
const TONE_VARIANT = {
  ok: 'success',
  wait: 'warning',
  bad: 'danger',
  neutral: 'neutral',
} as const;

/** Status as words plus an icon, 14px — never colour alone. */
export function StatusPill({
  tone,
  icon,
  children,
}: {
  tone: Tone;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Badge variant={TONE_VARIANT[tone]} size="lg">
      {icon}
      {children}
    </Badge>
  );
}

/** Tables never widen the page: they scroll inside their own card. */
export function TableBox({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'overflow-x-auto rounded-xl border border-border bg-surface shadow-xs',
        className,
      )}
    >
      {children}
    </div>
  );
}
