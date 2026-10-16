import Link from 'next/link';
import { ArrowLeft, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react';

import { siteConfig } from '@/config/site';
import { ArabicQuote } from '@/shared/islamic/arabic-quote';
import { CrescentMark } from '@/shared/islamic/crescent-mark';
import { GeometricPattern } from '@/shared/islamic/geometric-pattern';
import { MihrabFrame } from '@/shared/islamic/mihrab-frame';
import { Eyebrow } from '@/shared/layout/section';
import { Container } from '@/shared/layout/container';
import { Enter } from '@/shared/motion/enter';

/**
 * Three promises, each one a rule the product actually enforces — not
 * marketing. The badge wording mirrors `VERIFICATION_LEVELS`, the contact gate
 * is PRD TS-1, and there is no password column to leak.
 */
const PROMISES = [
  {
    icon: ShieldCheck,
    title: 'Credentials reviewed, not just claimed',
    body: 'A Sanad Verified badge means Noor checked the certificates against the institution that issued them.',
  },
  {
    icon: LockKeyhole,
    title: 'Your number stays yours',
    body: 'Phone and email are shared only once a booking is accepted — never before.',
  },
  {
    icon: KeyRound,
    title: 'No password to forget',
    body: 'A fresh six-digit code each time you sign in, sent to your email or phone.',
  },
] as const;

/**
 * Auth shell. No site header or footer: a sign-in page with full navigation
 * invites the user to wander off mid-flow.
 *
 * From `lg` it is a split: an ink panel that says what signing in gets you, and
 * the dawn field the form card sits on. Below `lg` the panel is dropped and the
 * card stands alone — on a phone the form is the whole job.
 *
 * Ornament follows the three-zone rule (ADR-007):
 *   - The ink panel's pattern is the quiet tier, held to the top of the panel
 *     behind the display headline (Zone 2) and faded to nothing before the
 *     promises and the du'ā, which are body copy (Zone 3).
 *   - The dawn field around the card is Zone 1 — the card is an opaque
 *     `bg-surface`, so no form field ever sits on the pattern. The mihrab stands
 *     *behind* the card, drawn, never masking (it clips nothing).
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh bg-background">
      <aside className="grain relative hidden w-[42%] max-w-[38rem] shrink-0 flex-col overflow-hidden surface-ink lg:flex">
        {/* Confined to the top of the panel and faded out downwards, so it sits
            behind the display headline only (Zone 2). The promises and the du'ā
            below are body copy (Zone 3) and must stand on plain ink. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[42%]" aria-hidden="true">
          <GeometricPattern
            motif="rosette8"
            scale={140}
            tone="ink-quiet"
            strokeWidth={1.3}
            fade="bottom"
          />
        </div>

        <div className="relative flex flex-1 flex-col justify-between gap-12 p-12 xl:p-16">
          <Enter>
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 rounded-md text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--focus-ring)]"
            >
              <CrescentMark className="size-8 text-primary" />
              <span className="font-display text-2xl tracking-tight">{siteConfig.name}</span>
            </Link>
          </Enter>

          <div className="flex flex-col gap-8">
            <Enter step={1}>
              <Eyebrow align="start">Welcome</Eyebrow>
            </Enter>
            {/* A <p>, not a heading: the form's h1 is the page's title, and
                this panel is context beside it, not a section of it. */}
            <Enter step={2} lcp>
              <p className="max-w-[16ch] type-display-lg text-balance">
                A teacher you can <span className="text-gradient-gold">trust</span>, a click away
              </p>
            </Enter>

            <Enter step={3} as="ul" className="flex max-w-md flex-col gap-6">
              {PROMISES.map((p) => (
                <li key={p.title} className="flex gap-4">
                  <span
                    aria-hidden="true"
                    className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary-subtle text-primary-subtle-foreground ring-1 ring-[var(--ornament-gold-line)] ring-inset"
                  >
                    <p.icon className="size-5" />
                  </span>
                  <span className="flex flex-col gap-1">
                    <span className="font-medium text-foreground">{p.title}</span>
                    <span className="text-sm leading-relaxed text-subtle-foreground">{p.body}</span>
                  </span>
                </li>
              ))}
            </Enter>
          </div>

          <Enter step={4}>
            <ArabicQuote
              arabic="رَّبِّ يَسِّرْ وَلَا تُعَسِّرْ"
              translation="My Lord, make it easy and do not make it hard."
              reference="Prophetic supplication"
              size="sm"
              className="max-w-sm"
            />
          </Enter>
        </div>
      </aside>

      <div className="bg-dawn relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <GeometricPattern
          motif="rosette8"
          scale={132}
          tone="ink"
          strokeWidth={1.3}
          fade="vignette"
        />
        {/* Behind the card, not around the form: the card is opaque, so the
            arch reads as the niche the card stands in and never as a ground
            under a field. 5:7, so it stays a mihrab rather than a dome. */}
        <MihrabFrame
          variant="mihrab"
          className="inset-x-0 top-1/2 mx-auto hidden aspect-[5/7] h-[min(54rem,94%)] -translate-y-1/2 sm:block"
        />

        <Container className="relative flex flex-1 flex-col items-center justify-center gap-8 py-10 sm:py-14">
          {/* header/footer rather than bare divs: without them the wordmark and
              the du‘ā sit outside every landmark, so a screen-reader user
              navigating by region cannot reach them at all (axe `region`).
              The panel carries the wordmark from `lg`. */}
          <header className="lg:hidden">
            <Enter>
              <Link
                href="/"
                className="flex items-center gap-2.5 rounded-md text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--focus-ring)]"
              >
                <CrescentMark className="size-8" />
                <span className="font-display text-2xl tracking-tight">{siteConfig.name}</span>
              </Link>
            </Enter>
          </header>

          <Enter
            as="main"
            id="main"
            lcp
            step={1}
            className="w-full max-w-md rounded-2xl border edge-gold bg-surface p-7 shadow-xl sm:p-10"
          >
            {children}
          </Enter>

          <footer className="flex flex-col items-center gap-6">
            <Enter step={3} className="lg:hidden">
              <ArabicQuote
                arabic="رَّبِّ يَسِّرْ وَلَا تُعَسِّرْ"
                translation="My Lord, make it easy and do not make it hard."
                reference="Prophetic supplication"
                size="sm"
                className="max-w-sm"
              />
            </Enter>
            <Enter step={4}>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-md link-underline text-sm text-subtle-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--focus-ring)]"
              >
                <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
                Back to {siteConfig.name}
              </Link>
            </Enter>
          </footer>
        </Container>
      </div>
    </div>
  );
}
