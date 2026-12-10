'use client';

import Link from 'next/link';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';

import { cn } from '@/lib/utils/cn';
import { Arch } from '@/shared/islamic/arch';
import { GeometricPattern } from '@/shared/islamic/geometric-pattern';
import { Button } from '@/shared/ui/button';

/**
 * The shared body of every `error.tsx` in the app.
 *
 * One component rather than six copies, for the same reason `PublicShell` exists:
 * six error screens would drift, and the one that drifted would be the one nobody
 * ever saw until it mattered.
 *
 * Two rules it exists to enforce:
 *
 *  1. **`error.message` is never rendered in production.** Errors forwarded from a
 *     Server Component already arrive redacted, but a client-side throw does not —
 *     its real message reaches the boundary intact, and in this app that message
 *     can carry a Postgres constraint name or a query fragment. The digest is
 *     shown instead: it is a hash, it leaks nothing, and it is the one thing that
 *     lets support match a report to a server log.
 *  2. **There is always a way out.** A retry *and* a link, because the error may
 *     be permanent — a boundary offering only "Try again" is a dead end that
 *     looks like a door.
 */
export function ErrorState({
  error,
  retry,
  title = 'Something went wrong',
  description,
  homeHref = '/',
  homeLabel = 'Go home',
  compact = false,
}: {
  error: Error & { digest?: string };
  /** `unstable_retry` from the `error.tsx` props (Next 16.2). */
  retry: () => void;
  title?: string;
  description?: string;
  homeHref?: string;
  homeLabel?: string;
  /** Content-only, for a boundary that renders inside a shell that survived. */
  compact?: boolean;
}) {
  const detail = process.env.NODE_ENV === 'development' ? error.message : null;

  return (
    <div
      className={cn(
        'relative flex flex-col items-center gap-6 text-center',
        compact ? 'py-16' : 'py-24 sm:py-32',
      )}
    >
      {!compact && <GeometricPattern motif="rosette8" scale={104} opacity={0.05} fade="radial" />}

      {!compact && (
        <span
          aria-hidden="true"
          lang="ar"
          className="relative -mb-2 font-[family-name:var(--font-arabic)] text-5xl leading-none text-accent-text sm:text-6xl"
        >
          عُذْرًا
        </span>
      )}

      <Arch
        bordered
        className={cn(
          'relative grid place-items-center bg-primary-subtle text-primary',
          compact ? 'h-24 w-20' : 'h-40 w-32',
        )}
      >
        <AlertTriangle
          className={cn('relative', compact ? 'size-7' : 'size-10')}
          aria-hidden="true"
        />
      </Arch>

      <div className="relative flex flex-col items-center gap-3">
        <h1 className={cn('max-w-[22ch]', compact ? 'type-h1' : 'type-display-lg')}>{title}</h1>
        <p className="max-w-prose leading-relaxed text-pretty text-muted-foreground">
          {description ??
            'This is our fault, not yours. Nothing you had already saved has been lost — try again, and if it keeps happening tell us and quote the reference below.'}
        </p>
      </div>

      <div className="relative flex flex-col gap-3 sm:flex-row">
        <Button size="lg" onClick={() => retry()}>
          <RotateCcw aria-hidden="true" />
          Try again
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href={homeHref}>
            <Home aria-hidden="true" />
            {homeLabel}
          </Link>
        </Button>
      </div>

      {/* A reference, not a stack trace. `digest` is a hash of the thrown error
          that also appears in the server log, so support can find the cause from
          a screenshot without the user ever being shown our internals. */}
      {error.digest && (
        <p className="relative text-xs text-muted-foreground">
          Reference <span className="font-mono">{error.digest}</span>
        </p>
      )}

      {detail && (
        <pre className="relative max-w-full overflow-x-auto rounded-lg border border-border bg-surface-sunken p-4 text-start font-mono text-xs text-subtle-foreground">
          {detail}
        </pre>
      )}
    </div>
  );
}
