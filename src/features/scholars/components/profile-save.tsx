import { getSessionContext } from '@/lib/auth/session';
import { Skeleton } from '@/shared/ui/skeleton';

import { isBookmarked } from '../bookmarks';
import { SaveButton } from './save-button';

/**
 * The profile's Save control — the per-visitor leaf of an otherwise cached page.
 *
 * UF-1 has a seeker bookmarking from the profile, and the Saved page's empty
 * state tells them to "tap the bookmark on any profile"; until this existed the
 * only place to save was a search card.
 *
 * Whether *this* visitor has saved *this* scholar is per-user, so it reads the
 * session — and must therefore sit inside its own `<Suspense>` with
 * `ProfileSaveFallback`, exactly like the search results read the session for
 * their cards. The rest of the profile stays in the static shell; only this one
 * button streams.
 *
 * Signed out still renders the button: the tap explains that saving needs an
 * account and offers sign-in with a `next` back to this profile (see
 * `SaveButton`). A scholar viewing their own profile gets nothing — saving
 * yourself is not a feature.
 */
export async function ProfileSave({
  scholarId,
  scholarName,
}: {
  scholarId: string;
  scholarName: string;
}) {
  const session = await getSessionContext();
  if (session?.user.id === scholarId) return null;

  const saved = session ? await isBookmarked(session.user.id, scholarId) : false;

  return (
    <SaveButton
      variant="full"
      size="lg"
      shape="pill"
      scholarId={scholarId}
      scholarName={scholarName}
      saved={saved}
      signedIn={Boolean(session)}
    />
  );
}

/**
 * Occupies the button's exact box — `size="lg"` is h-13, and "Save"/"Saved" plus
 * the icon at px-7 measures ~7.5rem — so the row does not reflow when the real
 * control streams in. A skeleton rather than an inert "Save": a button that is
 * visible and does nothing is worse than a placeholder that is honestly one.
 */
export function ProfileSaveFallback() {
  return <Skeleton className="h-13 w-[7.75rem] rounded-full" />;
}
