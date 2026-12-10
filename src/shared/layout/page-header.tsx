import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';
import { GeometricPattern } from '@/shared/islamic/geometric-pattern';
import { MihrabFrame } from '@/shared/islamic/mihrab-frame';
import { OrnamentDivider } from '@/shared/islamic/ornament-divider';
import { Enter } from '@/shared/motion/enter';
import { Container } from './container';
import { Eyebrow } from './section';

/**
 * The banner every non-home public page arrives on — the SEO city and category
 * leaves, /about, /pricing, /faq, /contact, /privacy, /terms, /safeguarding and
 * /become-a-scholar all route through here, which makes it the single highest
 * leverage surface in the product.
 *
 * `tone="light"` (the default, ADR-012) is a daylight wash on the ivory page: the
 * gradient's pool of light sits where an arch would, two gold-and-emerald
 * mihrab outlines stand in the dead margins at `xl:` like a colonnade, and the
 * title takes the emerald heading ink. `tone="ink"` is the deep-emerald band,
 * reserved for the one panel a page may spend on it; every token remaps inside
 * `surface-ink`, so children need no variant either way.
 *
 * The ornament follows the three-zone rule (docs/06-design-system.md): the
 * plane behind the title is the quiet tier *and* vignetted to nothing under the
 * copy; the arches are Zone 1, in margins nothing sits in. No muqarnas: the
 * premium pass (ADR-008) moved the vaulting out of every page's first screen.
 */
export function PageHeader({
  overline,
  title,
  description,
  children,
  tone = 'light',
  align = 'center',
  className,
}: {
  overline?: string;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  tone?: 'ink' | 'light';
  align?: 'center' | 'start';
  className?: string;
}) {
  const ink = tone === 'ink';
  const centered = align === 'center';

  return (
    <header
      className={cn(
        'relative overflow-hidden',
        ink ? 'grain surface-ink' : 'bg-primary-subtle',
        'border-b border-border',
        className,
      )}
    >
      {ink && (
        <GeometricPattern
          motif="rosette8"
          scale={140}
          tone="ink-quiet"
          strokeWidth={1.3}
          fade="vignette"
        />
      )}

      {/* Two niches in the margins, Zone 1: nothing sits on them. `xl:` only —
          below 1280px the title column reaches the edges and the arches would
          stand behind the text. Logical insets, none negative. The 5:7 box is
          what keeps the silhouette a mihrab rather than a dome. */}
      {ink && centered && (
        <>
          <MihrabFrame
            variant="mihrab"
            className="start-[5%] bottom-0 hidden h-[78%] max-h-80 w-auto xl:block xl:aspect-[5/7]"
          />
          <MihrabFrame
            variant="mihrab"
            className="end-[5%] bottom-0 hidden h-[78%] max-h-80 w-auto xl:block xl:aspect-[5/7]"
          />
        </>
      )}

      <Container
        className={cn(
          'relative flex flex-col gap-6 py-14 sm:py-20 lg:py-24',
          centered ? 'items-center text-center' : 'items-start text-start',
        )}
      >
        {overline && (
          <Enter step={0}>
            <Eyebrow align={align}>{overline}</Eyebrow>
          </Enter>
        )}
        {/* The title is the LCP candidate on every interior page: it moves but
            never fades, so it is painted at first frame. */}
        <Enter lcp step={1} as="h1" className="max-w-[20ch] type-display-lg">
          {title}
        </Enter>
        {description && (
          <Enter step={2} as="p" className="type-lede text-subtle-foreground">
            {description}
          </Enter>
        )}
        {ink && (
          <Enter step={3} className="w-full">
            <OrnamentDivider size="sm" className={cn(!centered && 'mx-0')} />
          </Enter>
        )}
        {children && (
          <Enter step={4} className={cn('flex flex-col gap-4', centered && 'items-center')}>
            {children}
          </Enter>
        )}
      </Container>
    </header>
  );
}

/**
 * The dashboard's page heading.
 *
 * Deliberately not `PageHeader`: that one is a centred, patterned hero built for
 * a marketing page arriving cold. Inside the dashboard the user already knows
 * where they are, the sidebar is doing the orienting, and a 24rem-tall centred
 * banner on every route would push the actual content below the fold on a
 * laptop. Left-aligned, one gold rule, actions on the same line.
 */
const ARABIC_BY_TITLE: Record<string, string> = {
  Messages: 'الرسائل',
  Notifications: 'الإشعارات',
  Settings: 'الإعدادات',
  Reviews: 'التقييمات',
  'Write a review': 'التقييمات',
  Applications: 'الطلبات',
  'Find work': 'الفرص',
  'My profile': 'الملف الشخصي',
  'Edit profile': 'الملف الشخصي',
  'Saved profiles': 'المحفوظات',
  'Saved searches': 'المحفوظات',
  'My requests': 'الطلبات',
  'Post a request': 'الطلبات',
  Enquiries: 'الاستفسارات',
  'My enquiries': 'الاستفسارات',
  'Admin overview': 'الإدارة',
  'Verification queue': 'التوثيق',
  'Audit log': 'السجل',
  Cities: 'المدن',
  Testimonials: 'الشهادات',
  Engagements: 'الحجوزات',
  Requests: 'الطلبات',
  'Contact inbox': 'الوارد',
};

/**
 * The dashboard's page heading.
 *
 * Deliberately not `PageHeader`: that one is a centred, patterned hero built for
 * a marketing page arriving cold. Inside the dashboard the user already knows
 * where they are, the sidebar is doing the orienting, and a 24rem-tall centred
 * banner on every route would push the actual content below the fold on a
 * laptop. Left-aligned, actions on the same line, no rule: v3 keeps it plain.
 *
 * The Arabic word at the trailing edge is an accent, never the title: it is
 * `aria-hidden`, `lang="ar"`, large enough (>=30px) to be display type and sits
 * beside the heading rather than behind any copy, so no ornament touches body
 * text (Zone 3). Hidden below `sm`, where the row has no room to spare.
 */
export function DashboardHeader({
  overline,
  title,
  description,
  children,
  arabic,
}: {
  /** Optional gold eyebrow — the section of the dashboard, or the role. */
  overline?: string;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  /** Overrides the Arabic accent looked up from the title. `null` hides it. */
  arabic?: string | null;
}) {
  const accent = arabic === undefined ? ARABIC_BY_TITLE[title] : arabic;
  return (
    <header className="flex flex-col gap-5 pt-8 pb-8 sm:pt-12">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-col gap-2">
          {overline && <p className="text-base font-semibold text-accent-text">{overline}</p>}
          <h1 className="type-h1">{title}</h1>
          {description && (
            <p className="max-w-2xl text-lg leading-relaxed text-subtle-foreground">
              {description}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          {children}
          {accent && (
            <span
              aria-hidden="true"
              lang="ar"
              dir="rtl"
              className="hidden ps-2 font-[family-name:var(--font-arabic)] text-4xl leading-none text-accent-text lg:block"
            >
              {accent}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}

/**
 * Long-form text. Measure capped at 65ch and headings on the display face, so
 * legal and editorial pages read like the rest of the product rather than like
 * a pasted document.
 */
export function Prose({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'prose-measure mx-auto flex flex-col gap-5 leading-relaxed text-subtle-foreground',
        '[&_h2]:mt-8 [&_h2]:type-h2 [&_h2]:text-foreground [&_h2]:first:mt-0',
        '[&_h3]:mt-4 [&_h3]:type-h3 [&_h3]:text-foreground',
        '[&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2 [&_ul]:ps-6',
        '[&_ol]:flex [&_ol]:list-decimal [&_ol]:flex-col [&_ol]:gap-2 [&_ol]:ps-6',
        '[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4',
        '[&_strong]:font-semibold [&_strong]:text-foreground',
        className,
      )}
    >
      {children}
    </div>
  );
}
