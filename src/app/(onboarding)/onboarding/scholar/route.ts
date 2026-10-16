import { firstIncompleteStep, getMyDraft } from '@/features/onboarding/queries';
import { hasAtLeast } from '@/lib/auth/roles';
import { SCHOLAR_WIZARD_RESUME } from '@/lib/auth/redirect';
import { getSessionContext } from '@/lib/auth/session';
import { relativeRedirect } from '@/lib/http/redirect';

/**
 * `/onboarding/scholar` — "take me back to where I left off".
 *
 * docs/09 §6 sends a draft scholar to `/onboarding/scholar/${nextIncompleteStep}`
 * after sign-in. Which step that is needs the whole draft, and
 * `resolveDestination` is a pure function in `lib/` that can neither load it nor
 * import `features/onboarding`. So it points here, and this resolves the step
 * with the same `firstIncompleteStep` the dashboard's "Resume" button uses — one
 * definition of "next", not two that can disagree.
 *
 * A route handler rather than a page, for the same reason as `/signup`: it renders
 * nothing, and under Cache Components a page that reads the session only to
 * redirect would need a Suspense boundary around content that never exists.
 */
export async function GET() {
  // Layer two of three: proxy already gates `/onboarding`, but a handler must
  // never assume proxy ran (docs/09 §7).
  const ctx = await getSessionContext();
  if (!ctx) {
    return relativeRedirect(`/login?next=${encodeURIComponent(SCHOLAR_WIZARD_RESUME)}`);
  }
  if (!hasAtLeast(ctx.role, 'scholar')) {
    return relativeRedirect('/onboarding/role');
  }

  const draft = await getMyDraft(ctx.user.id);
  return relativeRedirect(`/onboarding/scholar/${firstIncompleteStep(draft)}`);
}
