import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Quote } from 'lucide-react';

import { listTestimonials } from '@/features/admin/queries';
import {
  NewTestimonial,
  TestimonialCard,
} from '@/features/marketing/components/testimonial-editor';
import { requireStaff } from '@/lib/auth/guards';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

import {
  CardStackSkeleton,
  EmptyState,
  StackItem,
} from '../../../(dashboard)/_components/work-surface';

export const metadata: Metadata = {
  title: 'Testimonials',
  robots: { index: false, follow: false },
};

/**
 * Curating the home page's testimonials (PRD C8, docs/10 §3).
 *
 * This was the only content on `/` with no editor: the section that speaks in a
 * family's own voice could be changed only by writing a migration, so in practice
 * it was frozen at whatever the seed said.
 *
 * `requireStaff()` here, not `requireAdmin()`, and the difference is deliberate.
 * A moderator may *read* this page — `testimonials_public_read` is
 * `is_published or is_staff()`, so they can see the drafts, which matters when a
 * report mentions a quote on the home page. The write is admin-only, and that is
 * enforced by `testimonials_admin_write` (`is_admin()`) rather than by this guard:
 * a moderator who reaches the controls is refused by RLS, and the action reports
 * the zero-row result as a refusal rather than as success. So the note below is
 * telling the truth about the database, not describing a UI convention.
 */
export default function AdminTestimonialsPage() {
  return (
    <>
      <DashboardHeader
        overline="Content"
        title="Testimonials"
        description="What the home page quotes. Published ones appear in the order below; drafts are visible only here."
      >
        <Suspense fallback={<Skeleton className="h-9 w-40" />}>
          <NewButton />
        </Suspense>
      </DashboardHeader>
      <Suspense fallback={<ListSkeleton />}>
        <List />
      </Suspense>
    </>
  );
}

/**
 * The create button is behind its own boundary because it must not render for a
 * moderator, and knowing the role means reading cookies.
 */
async function NewButton() {
  const ctx = await requireStaff('/admin/testimonials');
  if (ctx.role !== 'admin') return null;
  return <NewTestimonial />;
}

async function List() {
  const ctx = await requireStaff('/admin/testimonials');
  const testimonials = await listTestimonials();

  const published = testimonials.filter((t) => t.isPublished).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Badge size="lg" variant={published > 0 ? 'success' : 'warning'} dot>
          {published} on the home page
        </Badge>
        <span className="text-sm text-muted-foreground">
          {testimonials.length - published} draft
          {testimonials.length - published === 1 ? '' : 's'}
        </span>
      </div>

      {ctx.role === 'moderator' && (
        <p className="max-w-prose text-sm text-muted-foreground">
          Editing testimonials is admin-only. The database enforces it — the write policy on{' '}
          <code className="font-mono">testimonials</code> is{' '}
          <code className="font-mono">is_admin()</code>, so the controls are hidden here *and* a
          write would be refused if they were not.
        </p>
      )}

      {testimonials.length === 0 ? (
        <Empty canEdit={ctx.role === 'admin'} />
      ) : (
        <ul className="flex flex-col gap-4">
          {testimonials.map((t, i) => (
            <StackItem key={t.id} index={i}>
              {ctx.role === 'admin' ? (
                <TestimonialCard testimonial={t} />
              ) : (
                <ReadOnlyCard
                  quote={t.quote}
                  authorName={t.authorName}
                  meta={[t.authorRole, t.authorCity].filter(Boolean).join(', ')}
                  published={t.isPublished}
                />
              )}
            </StackItem>
          ))}
        </ul>
      )}

      <p className="max-w-prose text-sm text-muted-foreground">
        The home page reads these through a cached query. Publishing invalidates that cache in the
        same request, so a change is visible on the next load rather than eventually.
      </p>
    </div>
  );
}

function ReadOnlyCard({
  quote,
  authorName,
  meta,
  published,
}: {
  quote: string;
  authorName: string;
  meta: string;
  published: boolean;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-5 sm:p-6">
        <Badge size="lg" variant={published ? 'success' : 'neutral'} className="self-start" dot>
          {published ? 'on the home page' : 'draft'}
        </Badge>
        <blockquote className="border-s-2 border-[var(--color-gold-500)] ps-4 font-display text-lg leading-relaxed text-foreground">
          &ldquo;{quote}&rdquo;
        </blockquote>
        <p className="text-sm">
          <span className="font-medium">{authorName}</span>
          {meta && <span className="text-muted-foreground"> · {meta}</span>}
        </p>
      </CardContent>
    </Card>
  );
}

function Empty({ canEdit }: { canEdit: boolean }) {
  return (
    <EmptyState
      icon={<Quote />}
      title="Nothing quoted yet"
      actions={
        <>
          {canEdit && <NewTestimonial />}
          <Button asChild variant="neutral">
            <Link href="/admin/reviews">Read what people wrote in reviews</Link>
          </Button>
        </>
      }
    >
      {canEdit
        ? 'The home page hides the whole section when there is nothing to show, so an empty list is safe rather than broken. Add a quote once a family has given you one in writing.'
        : 'The home page hides the whole section when there is nothing to show. Adding a quote is admin-only.'}
    </EmptyState>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-7 w-48" />
      <CardStackSkeleton cards={3} />
    </div>
  );
}
