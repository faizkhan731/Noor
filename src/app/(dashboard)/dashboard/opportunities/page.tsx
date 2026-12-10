import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowLeft, ArrowRight, Inbox } from 'lucide-react';

import { BoardFilters } from '@/features/requests/components/board-filters';
import { RequestCard, RequestCardSkeleton } from '@/features/requests/components/request-card';
import { boardUrl, parseBoardParams } from '@/features/requests/board-params';
import { BOARD_PAGE_SIZE, browseRequests } from '@/features/requests/queries';
import { requireRole } from '@/lib/auth/guards';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

import { EmptyState, ResultCount, StackItem } from '../../_components/work-surface';

export const metadata: Metadata = {
  title: 'Find work',
  robots: { index: false, follow: false },
};

/**
 * One treatment for a page link that leads nowhere, so the two ends of the
 * pagination cannot drift apart again. See the note at the call site.
 */
const INACTIVE_PAGE_LINK = 'pointer-events-none text-muted-foreground';

/**
 * The request board — the scholar's side of the marketplace.
 *
 * Everything rendered here comes from `browse_requests()`, a `security definer`
 * function whose return type physically cannot carry a seeker's name, phone,
 * email or address (migration 0032). The `requests` table itself is unreadable
 * to a scholar under RLS, so there is no second path to guard.
 */
export default function OpportunitiesPage(props: PageProps<'/dashboard/opportunities'>) {
  return (
    <>
      <DashboardHeader
        overline="Work"
        title="Find work"
        description="Families and masjids post what they need. Reply to the ones that fit — they never see your number, and you never see theirs."
      />

      <div className="grid gap-8 lg:grid-cols-[19rem_minmax(0,1fr)]">
        {/* The filter panel reads `useSearchParams`, so it needs a boundary of
            its own or the whole route opts out of the static shell. */}
        <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
          <BoardFilters />
        </Suspense>

        <Suspense fallback={<BoardSkeleton />}>
          <Board searchParams={props.searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Board({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Layer two of three. `scholar` rather than `authenticated`: a seeker landing
  // here would see a board of things they cannot reply to.
  await requireRole('scholar', '/dashboard/opportunities');

  const params = parseBoardParams(await searchParams);
  const { items, total } = await browseRequests(params);

  const pages = Math.max(1, Math.ceil(total / BOARD_PAGE_SIZE));

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<Inbox />}
        title="Nothing matches those filters"
        actions={
          <>
            <Button asChild variant="neutral">
              <Link href="/dashboard/opportunities">Clear filters</Link>
            </Button>
            <Button asChild>
              <Link href="/onboarding/scholar/services">Update my services</Link>
            </Button>
          </>
        }
      >
        New requests are posted every day. Widen the filters, or make sure your profile lists the
        services you offer — we notify you when a matching request arrives.
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <ResultCount>
        <span className="font-medium text-foreground">{total}</span> open{' '}
        {total === 1 ? 'request' : 'requests'}
      </ResultCount>

      <ul className="grid gap-5 xl:grid-cols-2">
        {items.map((r, i) => (
          <StackItem key={r.id} index={i} className="h-full">
            <RequestCard request={r} href={`/dashboard/opportunities/${r.id}`} />
          </StackItem>
        ))}
      </ul>

      {pages > 1 && (
        <nav
          aria-label="Pagination"
          className="flex items-center justify-between gap-4 border-t border-border pt-5"
        >
          {/*
            No `disabled` prop on either button, and that is a fix rather than an
            omission.

            `<Button asChild>` renders its child, so `disabled` landed on an `<a>` —
            not a valid attribute there, ignored by the browser, and it had it on
            "Previous" and not on "Next", so the two behaved differently for no
            reason. The trio that actually works is `aria-disabled` (announced),
            `tabIndex={-1}` (out of the tab order) and `pointer-events-none` (not
            clickable), applied identically to both through one constant.

            Dimmed with `text-muted-foreground` rather than `opacity-50`: opacity
            composites away a contrast guarantee — `opacity-60` on this very token
            shipped at 2.43:1 once — and WCAG's inactive-control exemption is a reason
            it is not a *failure*, not a reason to make it hard to read.
          */}
          <Button asChild variant="neutral" size="sm">
            <Link
              href={boardUrl('/dashboard/opportunities', { ...params, page: params.page - 1 })}
              aria-disabled={params.page <= 1 || undefined}
              tabIndex={params.page <= 1 ? -1 : undefined}
              className={params.page <= 1 ? INACTIVE_PAGE_LINK : undefined}
            >
              <ArrowLeft aria-hidden="true" />
              Previous
            </Link>
          </Button>
          <span className="text-base text-muted-foreground" data-tabular>
            Page {params.page} of {pages}
          </span>
          <Button asChild variant="neutral" size="sm">
            <Link
              href={boardUrl('/dashboard/opportunities', { ...params, page: params.page + 1 })}
              aria-disabled={params.page >= pages || undefined}
              tabIndex={params.page >= pages ? -1 : undefined}
              className={params.page >= pages ? INACTIVE_PAGE_LINK : undefined}
            >
              Next
              <ArrowRight data-icon="trailing" aria-hidden="true" />
            </Link>
          </Button>
        </nav>
      )}
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <Skeleton className="h-4 w-32" />
      <div className="grid gap-5 xl:grid-cols-2">
        {Array.from({ length: 6 }, (_, i) => (
          <RequestCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
