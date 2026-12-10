import Link from 'next/link';
import { Compass, Home, Search } from 'lucide-react';

import { Arch } from '@/shared/islamic/arch';
import { GeometricPattern } from '@/shared/islamic/geometric-pattern';
import { Container } from '@/shared/layout/container';
import { Button } from '@/shared/ui/button';

/**
 * "Not found", as a body rather than as a page.
 *
 * ## Why this exists, and why the public routes do not call `notFound()`
 *
 * `notFound()` **returns HTTP 500** on the four public routes that combine
 * `generateStaticParams` with a streaming layout — measured on Next 16.2.12
 * against a production build:
 *
 * ```
 * /scholars/nope                 500   Internal Server Error   (21 bytes, no HTML)
 * /india/maharashtra/hyderabad   500   ← a real city under the wrong state
 * ```
 *
 * The server logs `DYNAMIC_SERVER_USAGE` followed by
 * `Invalid revalidate configuration provided: 0 < 1`. That last throw is in
 * `next/dist/build/templates/app-page.js`: for an **SSG** route Next refuses to
 * store a cache entry whose revalidate is below 1, and the `notFound()` path
 * produces exactly 0. Bisected with a throwaway probe route — `notFound()` on
 * demand is fine on its own, fine after a `'use cache'` read, fine with
 * `generateMetadata`, and fine under a synthetic layout that reads cookies inside
 * `<Suspense>`; it breaks when the route sits under `(discovery)/layout.tsx`, i.e.
 * a real streaming shell. Adding a group-level `not-found.tsx` does not help.
 *
 * A 404 *status* is not available to these routes in any case. Next's own docs are
 * explicit (`03-file-conventions/loading.md` § Status Codes): once a Suspense
 * fallback has rendered the headers are already sent, so a streamed 404 is a
 * `200` carrying `<meta name="robots" content="noindex">`, and "in the streaming
 * case this does not lead to indexation because the page is explicitly marked
 * noindex". Our public routes are PPR shells with a streaming header, so they are
 * always in that case.
 *
 * So the pages render this component and set `robots: { index: false }`
 * themselves. That is the documented outcome, produced deterministically, instead
 * of a framework path that produces a bare-text 500. It also fixes a second bug
 * on the way: `notFound()` keeps the parent layouts, so the root `not-found.tsx`
 * (which brings its own `SiteHeader`, `<main>` and `SiteFooter`) rendered *inside*
 * `PublicShell`'s — two headers, two footers and two `<main>` landmarks on one
 * page.
 *
 * Revisit when Next fixes the throw: a `notFound()` that answers 200 + noindex
 * would be simpler than this, and the recipe for checking is at the top of this
 * comment.
 *
 * Renders no `<main>` and no chrome — the caller's layout supplies both.
 */
export function NotFoundState({
  title = 'This page could not be found',
  // Generic, because the root `not-found.tsx` serves every route — dashboard
  // records included, where "the profile may have been unlisted" made no sense.
  // The profile pages pass their own wording.
  description = 'The link may be out of date, or what it pointed to may have been removed. Head back home, or search for what you were looking for.',
  action,
}: {
  title?: string;
  description?: string;
  /** An extra, more specific way back — a city page, say. */
  action?: { href: string; label: string };
}) {
  return (
    <div className="bg-background relative flex flex-1 items-center overflow-hidden">
      <GeometricPattern motif="rosette8" scale={104} opacity={0.05} fade="radial" />
      <Container className="relative flex flex-col items-center gap-7 py-24 text-center sm:py-32">
        <div className="flex flex-col items-center gap-4">
          {/* A gentle word, not a verse: "pardon". Display-size Arabic standing
              alone above the arch — no body copy sits on it (Zone 2). */}
          <span
            aria-hidden="true"
            lang="ar"
            className="font-[family-name:var(--font-arabic)] text-5xl leading-none text-accent-text sm:text-6xl"
          >
            عَفْوًا
          </span>
          <Arch
            bordered
            className="grid h-36 w-28 place-items-center bg-primary-subtle text-primary"
          >
            <GeometricPattern motif="zellige" scale={44} opacity={0.14} />
            <Compass className="relative size-9" aria-hidden="true" />
          </Arch>
        </div>

        <h1 className="max-w-[20ch] type-display-lg">{title}</h1>
        <p className="max-w-prose text-lg leading-relaxed text-pretty text-muted-foreground">
          {description}
        </p>

        <div className="flex flex-col gap-3 sm:flex-row">
          {action && (
            <Button asChild size="lg">
              <Link href={action.href}>{action.label}</Link>
            </Button>
          )}
          <Button asChild size="lg" variant={action ? 'outline' : 'primary'}>
            <Link href="/scholars">
              <Search aria-hidden="true" /> Browse scholars
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/">
              <Home aria-hidden="true" /> Go home
            </Link>
          </Button>
        </div>
      </Container>
    </div>
  );
}
