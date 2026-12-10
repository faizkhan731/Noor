import Link from 'next/link';
import { Check, Clock, MapPin, Users, Video, Wallet } from 'lucide-react';

import { formatSalaryRange } from '@/lib/format/money';
import { REQUEST_AUDIENCES, TIMES_OF_DAY } from '@/config/site';
import { Badge } from '@/shared/ui/badge';
import { Card, CardContent } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

import type { RequestCard as RequestCardData } from '../queries';

/** "3 days ago". No library: one relative string does not justify 12 KB. */
export function timeAgo(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

const AUDIENCE_LABEL = Object.fromEntries(REQUEST_AUDIENCES.map((a) => [a.value, a.label]));
const TIME_LABEL = Object.fromEntries(TIMES_OF_DAY.map((t) => [t.value, t.label]));

/**
 * One request, as a scholar sees it.
 *
 * Everything rendered here came out of `browse_requests()`, whose composite
 * return type cannot express a seeker id, a phone number, an email or a street
 * address (migration 0032). So this component is *incapable* of leaking those,
 * and that is by construction rather than by remembering not to add them.
 *
 * A server component: no state, no handlers, and it appears twelve at a time.
 */
export function RequestCard({ request, href }: { request: RequestCardData; href: string }) {
  const budget = formatSalaryRange(
    request.budgetMinMinor,
    request.budgetMaxMinor,
    request.budgetCurrency,
    request.budgetPeriod,
  );

  const place = [request.cityName, request.stateName].filter(Boolean).join(', ');

  return (
    <Card interactive className="h-full">
      <CardContent className="flex h-full flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="type-h3 text-lg leading-snug">
            {/* Stretched link — the whole card is one target, and the title is
                its accessible name. */}
            <Link href={href} className="after:absolute after:inset-0 after:content-['']">
              {request.title}
            </Link>
          </h3>
          {request.hasApplied && (
            <Badge variant="success" className="shrink-0">
              <Check className="size-3" aria-hidden="true" />
              Replied
            </Badge>
          )}
        </div>

        <ul className="flex flex-wrap gap-1.5">
          {request.serviceNames.slice(0, 4).map((name) => (
            <li key={name}>
              <Badge variant="primary">{name}</Badge>
            </li>
          ))}
          {request.serviceNames.length > 4 && (
            <li>
              <Badge variant="outline">+{request.serviceNames.length - 4}</Badge>
            </li>
          )}
        </ul>

        <dl className="flex flex-col gap-2 text-base text-subtle-foreground">
          <Fact icon={<Users className="size-4" aria-hidden="true" />} label="For">
            {AUDIENCE_LABEL[request.audience] ?? request.audience}
            {request.learnerCount
              ? ` · ${request.learnerCount} student${request.learnerCount > 1 ? 's' : ''}`
              : ''}
          </Fact>

          <Fact
            icon={
              request.mode === 'online' ? (
                <Video className="size-4" aria-hidden="true" />
              ) : (
                <MapPin className="size-4" aria-hidden="true" />
              )
            }
            label="Where"
          >
            {request.mode === 'online' ? 'Online' : place || 'In person'}
            {request.mode === 'both' && place ? ' · online or in person' : ''}
          </Fact>

          {request.times.length > 0 && (
            <Fact icon={<Clock className="size-4" aria-hidden="true" />} label="When">
              {request.times.map((t) => TIME_LABEL[t] ?? t).join(', ')}
            </Fact>
          )}

          {budget && (
            <Fact icon={<Wallet className="size-4" aria-hidden="true" />} label="Budget">
              {budget}
            </Fact>
          )}
        </dl>

        {request.notes && (
          <p className="line-clamp-2 text-base leading-relaxed text-muted-foreground">
            {request.notes}
          </p>
        )}

        <div className="mt-auto flex items-center justify-between gap-3 pt-1 text-sm text-muted-foreground">
          <span>{timeAgo(request.createdAt)}</span>
          <span>
            {request.applicationCount === 0
              ? 'No replies yet'
              : `${request.applicationCount} ${request.applicationCount === 1 ? 'reply' : 'replies'}`}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * One labelled fact.
 *
 * The label is a real `<dt>` in a `sr-only` span rather than an `aria-label` on
 * the icon: neither a `<div>` nor a `<span>` has a role that supports an
 * accessible name, so an `aria-label` there is silently discarded. This has
 * shipped three times in this codebase (see AGENTS.md) — real text, always.
 */
function Fact({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 shrink-0 text-muted-foreground">{icon}</span>
      <dt className="sr-only">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

/** Mirrors `RequestCard`: title, service badges, three facts, the footer line. */
export function RequestCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex h-full flex-col gap-4 rounded-xl border border-border bg-surface p-5 shadow-sm"
    >
      <Skeleton className="h-5 w-3/4" />
      <div className="flex gap-1.5">
        <Skeleton className="h-5 w-20 rounded-full" />
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
      <div className="flex flex-col gap-2.5">
        <Skeleton className="h-3.5 w-1/2" />
        <Skeleton className="h-3.5 w-2/5" />
        <Skeleton className="h-3.5 w-1/3" />
      </div>
      <div className="mt-auto flex justify-between pt-1">
        <Skeleton className="h-3 w-14" />
        <Skeleton className="h-3 w-20" />
      </div>
    </div>
  );
}
