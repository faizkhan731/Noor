import Link from 'next/link';
import type { ReactNode } from 'react';

import { isHashHref } from '@/config/nav';
import { Container } from '@/shared/layout/container';
import { Button } from '@/shared/ui/button';

type CtaBandProps = {
  overline?: string;
  title?: ReactNode;
  description?: ReactNode;
  primary?: { label: string; href: string };
  secondary?: { label: string; href: string };
};

/**
 * The closing scholar row (ADR-013): a thin rule, a heading, one outline button.
 * No panel and no ornament — the green panel above is the page's one deep ground,
 * and the footer carries the tile band beneath.
 */
export function CtaBand({
  overline,
  title = 'Are you a Hafiz, Qari, Alim or Mufti?',
  description = 'Create a free profile in about fifteen minutes. No commission.',
  primary = { label: 'Create your profile', href: '/become-a-scholar' },
  secondary,
}: CtaBandProps) {
  return (
    <section className="pb-20">
      <Container>
        <div className="flex flex-wrap items-center justify-between gap-5 border-t border-border-strong pt-10">
          <div>
            {overline && <p className="type-overline">{overline}</p>}
            <h2 className="font-display text-[26px] leading-tight font-medium tracking-[-0.015em] text-heading sm:text-[32px]">
              {title}
            </h2>
            <p className="text-muted-foreground">{description}</p>
          </div>
          <div className="flex flex-wrap gap-3 max-sm:w-full max-sm:flex-col">
            <Button asChild variant="outline">
              <Link href={primary.href}>{primary.label}</Link>
            </Button>
            {secondary && (
              <Button asChild variant="neutral">
                {isHashHref(secondary.href) ? (
                  <a href={secondary.href}>{secondary.label}</a>
                ) : (
                  <Link href={secondary.href}>{secondary.label}</Link>
                )}
              </Button>
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}
