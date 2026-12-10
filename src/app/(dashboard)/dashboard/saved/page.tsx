import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Bookmark } from 'lucide-react';

import { getSavedScholars } from '@/features/scholars/bookmarks';
import { ScholarCard } from '@/features/scholars/components/scholar-card';
import { requireUser } from '@/lib/auth/guards';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

import { EmptyState, StackItem } from '../../_components/work-surface';

export const metadata: Metadata = {
  title: 'Saved profiles',
  robots: { index: false, follow: false },
};

export default function SavedPage() {
  return (
    <>
      <DashboardHeader
        overline="Your shortlist"
        title="Saved profiles"
        description="Teachers you have kept for later. Nobody is told you saved them."
      />
      <Suspense fallback={<GridSkeleton />}>
        <Saved />
      </Suspense>
    </>
  );
}

async function Saved() {
  const ctx = await requireUser('/dashboard/saved');
  const scholars = await getSavedScholars(ctx.user.id);

  if (scholars.length === 0) {
    return (
      <EmptyState
        icon={<Bookmark />}
        title="Nothing saved yet"
        actions={
          <Button asChild>
            <Link href="/scholars">Browse teachers</Link>
          </Button>
        }
      >
        Tap the bookmark on any profile to keep it here. Useful when you are comparing a few
        teachers before deciding.
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-base text-muted-foreground" role="status">
        {scholars.length} saved {scholars.length === 1 ? 'teacher' : 'teachers'}
      </p>
      <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {scholars.map((s, i) => (
          <StackItem key={s.id} index={i} className="h-full">
            {/* `saved` is true by definition here, and passing it keeps the
                bookmark control on the card — so this page is also where you
                un-save, without navigating to the profile first. */}
            <ScholarCard scholar={s} saved signedIn />
          </StackItem>
        ))}
      </ul>
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-4 w-32" />
      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-72 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
