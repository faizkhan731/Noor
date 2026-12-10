import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

import { siteConfig } from '@/config/site';
import { ArchPhoto } from '@/shared/islamic/arch-photo';
import { CrescentMark } from '@/shared/islamic/crescent-mark';
import { TileBand } from '@/shared/islamic/tile-band';
import { Enter } from '@/shared/motion/enter';

/**
 * Auth shell (ADR-013). No site navigation: a sign-in page with full navigation
 * invites the user to wander off mid-flow. A tile band, the wordmark, then the
 * Madinah arch photograph beside an opaque white card. Below `lg` the photograph
 * is dropped and the card stands alone — on a phone the form is the whole job.
 * The card is Zone 3: nothing is ever drawn behind a field.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <TileBand />
      <header className="px-5 py-5 sm:px-10 sm:py-6">
        <Link
          href="/"
          className="flex w-max items-center gap-3 rounded-md text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--focus-ring)]"
        >
          <CrescentMark className="size-9" />
          <span className="font-display text-3xl tracking-tight">{siteConfig.name}</span>
        </Link>
      </header>

      <div className="flex flex-1 flex-wrap items-center justify-center gap-14 px-5 pt-4 pb-12 sm:px-10 sm:pb-16">
        <Enter className="hidden w-80 shrink-0 lg:block">
          <ArchPhoto
            src="/images/madinah-nabawi.jpg"
            alt="Masjid an-Nabawi in Madinah at dusk"
            width={320}
            height={420}
            priority
            sizes="320px"
          />
        </Enter>

        <Enter
          as="main"
          id="main"
          lcp
          step={1}
          className="w-full max-w-[30rem] min-w-0 rounded-xl border border-border bg-surface p-6 shadow-xl sm:p-11"
        >
          {children}
        </Enter>
      </div>

      <footer className="flex justify-center pb-10">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md link-underline text-base text-subtle-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--focus-ring)]"
        >
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
          Back to {siteConfig.name}
        </Link>
      </footer>
    </div>
  );
}
