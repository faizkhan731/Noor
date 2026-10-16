import type { ReactNode } from 'react';

import { ArrivalShell } from '@/features/onboarding/components/arrival-shell';

/**
 * The seeker's onboarding shell.
 *
 * Deliberately the same furniture as `/onboarding/role` — patterned dawn wash,
 * wordmark, a single card — so the two screens read as one continuous arrival
 * rather than two unrelated forms. No site header: this is a funnel, and a nav
 * bar here is an invitation to leave it.
 */
export default function SeekerOnboardingLayout({ children }: { children: ReactNode }) {
  return <ArrivalShell width="lg">{children}</ArrivalShell>;
}
