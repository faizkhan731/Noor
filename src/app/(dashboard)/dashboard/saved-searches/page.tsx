import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowRight, BellRing } from 'lucide-react';

import { SavedSearchControls } from '@/features/search/components/saved-search-controls';
import { getSavedSearches } from '@/features/search/saved-searches';
import { requireUser } from '@/lib/auth/guards';
import { formatDayShort } from '@/lib/format/date';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

import { CardStack, EmptyState, StackItem } from '../../_components/work-surface';

export const metadata: Metadata = {
  title: 'Saved searches',
  robots: { index: false, follow: false },
};

/**
 * Saved searches (docs/10 §2), and the alerts they drive.
 *
 * The alert itself is written by `/api/cron/saved-searches` once a day: a
 * notification, and an email unless the seeker has turned email off in Settings.
 */
export default function SavedSearchesPage() {
  return (
    <>
      <DashboardHeader
        overline="Your searches"
        title="Saved searches"
        description="Searches you are watching. When a new scholar matches one, we tell you."
      />
      <Suspense fallback={<ListSkeleton />}>
        <SavedSearches />
      </Suspense>
    </>
  );
}

async function SavedSearches() {
  const ctx = await requireUser('/dashboard/saved-searches');
  const searches = await getSavedSearches(ctx.user.id);

  if (searches.length === 0) {
    return (
      <EmptyState
        icon={<BellRing />}
        title="No saved searches yet"
        actions={
          <Button asChild>
            <Link href="/scholars">Search teachers</Link>
          </Button>
        }
      >
        Search for the teacher you need, then choose “Save search”. If nobody matches yet, “Notify
        me when one joins” does the same — and we tell you the day someone does.
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-base text-muted-foreground" role="status">
        {searches.length} saved {searches.length === 1 ? 'search' : 'searches'}
      </p>
      <CardStack>
        {searches.map((s, i) => (
          <StackItem key={s.id} index={i}>
            <Card>
              <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-lg leading-snug break-words">{s.label}</h2>
                    <p className="mt-0.5 text-base text-muted-foreground">
                      Saved {formatDayShort(s.createdAt)}
                      {s.lastNotifiedAt
                        ? ` · last alert ${formatDayShort(s.lastNotifiedAt)}`
                        : ' · no new matches yet'}
                    </p>
                  </div>
                  <Button asChild variant="neutral" size="md">
                    <Link href={s.href}>
                      See results<span className="sr-only"> for {s.label}</span>
                      <ArrowRight data-icon="trailing" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
                <div className="border-t border-border pt-4">
                  <SavedSearchControls id={s.id} label={s.label} notify={s.notify} />
                </div>
              </CardContent>
            </Card>
          </StackItem>
        ))}
      </CardStack>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-4 w-32" />
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-36 w-full rounded-xl" />
      ))}
    </div>
  );
}
