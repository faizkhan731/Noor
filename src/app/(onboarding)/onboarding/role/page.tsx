import type { Metadata } from 'next';
import { Suspense } from 'react';

import { RoleChooser } from '@/features/auth/components/role-chooser';
import { ArrivalShell } from '@/features/onboarding/components/arrival-shell';
import { requireUser } from '@/lib/auth/guards';
import { optionalNext } from '@/lib/auth/redirect';
import { Bismillah } from '@/shared/islamic/bismillah';
import { Skeleton } from '@/shared/ui/skeleton';

export const metadata: Metadata = {
  title: 'Welcome',
  robots: { index: false, follow: false },
};

export default function RolePage(props: PageProps<'/onboarding/role'>) {
  return (
    <ArrivalShell>
      {/* Both the identity read and searchParams are runtime data, so they
          sit behind one boundary and the surrounding shell prerenders. */}
      <Suspense fallback={<RoleSkeleton />}>
        <RoleContent searchParams={props.searchParams} />
      </Suspense>
    </ArrivalShell>
  );
}

async function RoleContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Layer two of three: proxy already redirected signed-out users, but a page
  // must never assume proxy ran (docs/09 §7).
  const ctx = await requireUser('/onboarding/role');

  const params = await searchParams;
  const raw = Array.isArray(params.next) ? params.next[0] : params.next;
  const next = optionalNext(raw);

  // `?role=` is intent carried from `/join` through the login detour. It decides
  // nothing and grants nothing — it only pre-selects the card, so someone who
  // already answered "I want to teach" is not asked to answer it twice.
  const rawRole = Array.isArray(params.role) ? params.role[0] : params.role;
  const initial = rawRole === 'seeker' ? 'seeker' : 'scholar';

  const firstName = (ctx.user.user_metadata?.full_name as string | undefined)?.split(' ')[0];

  return (
    <>
      <div className="mb-8 flex flex-col items-center gap-3 text-center">
        <Bismillah size="sm" />
        <span className="type-overline">Welcome to Noor</span>
        <h1 className="type-h1 text-balance">
          {firstName ? `Assalamu alaikum, ${firstName}` : 'Assalamu alaikum'}
        </h1>
        <p className="max-w-md text-pretty text-subtle-foreground">
          What brings you to Noor? Choose the one that fits you today.
        </p>
      </div>
      <RoleChooser next={next} initial={initial} />
    </>
  );
}

/** Mirrors the chooser: heading block, two side-by-side cards, the action. */
function RoleSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-hidden="true">
      <div className="flex flex-col items-center gap-3">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-9 w-72 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-60 w-full rounded-xl" />
        <Skeleton className="h-60 w-full rounded-xl" />
      </div>
      <Skeleton className="h-13 w-full rounded-lg" />
    </div>
  );
}
