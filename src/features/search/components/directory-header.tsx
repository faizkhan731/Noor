import type { ReactNode } from 'react';

import { Container } from '@/shared/layout/container';

/**
 * The header of the city and category pages (ADR-013): the same plain grammar as
 * the search header — place, headline, one honest sentence, one action — on the
 * page ground with no ornament.
 */
export function DirectoryHeader({
  overline,
  title,
  description,
  children,
}: {
  overline?: string;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="border-b border-border">
      <Container className="flex flex-col items-start gap-3 py-10 sm:py-14">
        {overline && <p className="type-overline">{overline}</p>}
        <h1 className="type-h1 max-w-[26ch] text-balance text-heading">{title}</h1>
        {description && (
          <p className="max-w-2xl text-lg text-pretty text-muted-foreground">{description}</p>
        )}
        {children && <div className="mt-2">{children}</div>}
      </Container>
    </header>
  );
}
