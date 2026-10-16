import Link from 'next/link';
import { CloudCheck } from 'lucide-react';

import { siteConfig } from '@/config/site';
import { CrescentMark } from '@/shared/islamic/crescent-mark';
import { Container } from '@/shared/layout/container';

/**
 * The scholar wizard's bar: the wordmark home to the dashboard and the one
 * promise that makes an eight-step form survivable — nothing typed is lost.
 *
 * Glass, sticky: the guide reserves glass for headers, and a bar that stays in
 * reach keeps "Everything saves as you go" in view on the long steps.
 * Shared by the step pages, the review page and the onboarding error boundary.
 */
export function WizardHeader({ promise = true }: { promise?: boolean }) {
  return (
    <header className="glass sticky top-0 z-30 border-b">
      <Container className="flex h-16 items-center justify-between gap-4">
        <Link
          href="/dashboard"
          className="flex items-center gap-2.5 rounded-md text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--focus-ring)]"
        >
          <CrescentMark className="size-6" />
          <span className="font-display text-lg tracking-tight">{siteConfig.name}</span>
        </Link>
        {promise && (
          <span className="inline-flex items-center gap-2 text-sm text-subtle-foreground">
            <CloudCheck className="size-4 text-primary" aria-hidden="true" />
            Everything saves as you go
          </span>
        )}
      </Container>
    </header>
  );
}
