import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

import { getScholarBySlug, getScholarSlugs } from '@/features/scholars/profile-queries';
import { PrintButton } from '@/features/scholars/components/print-button';
import { ResumeDocument } from '@/features/scholars/components/resume-document';
import { NotFoundState } from '@/shared/feedback/not-found-state';
import { Container } from '@/shared/layout/container';
import { Button } from '@/shared/ui/button';

/**
 * Mirrors the profile route's list.
 *
 * Without this, awaiting `params` is an uncached read and Cache Components
 * rejects the build — `params` only becomes statically known once the route
 * declares which values exist. Same empty-list sentinel as the profile page, for
 * the same reason: a fresh deployment has no published scholars.
 */
export async function generateStaticParams() {
  const slugs = await getScholarSlugs(200);
  return slugs.length > 0 ? slugs.map((slug) => ({ slug })) : [{ slug: '__none__' }];
}

export async function generateMetadata(
  props: PageProps<'/scholars/[slug]/resume'>,
): Promise<Metadata> {
  const { slug } = await props.params;
  const scholar = await getScholarBySlug(slug);

  return {
    title: scholar ? `${scholar.fullName} — résumé` : 'Résumé',
    // The profile page is the canonical surface. This is the same content in a
    // printable arrangement, so indexing it would split the ranking signal and
    // compete with the page people should actually land on.
    robots: { index: false, follow: true },
  };
}

export default async function ResumePage(props: PageProps<'/scholars/[slug]/resume'>) {
  const { slug } = await props.params;
  const scholar = await getScholarBySlug(slug);

  /* Rendered rather than thrown: `notFound()` answers a bare-text 500 on this
     route — see `shared/feedback/not-found-state.tsx`. `robots: noindex` is
     already set for every response here, so nothing extra is needed for that. */
  if (!scholar) {
    return (
      <NotFoundState
        title="No résumé for that link"
        description="The profile may have been unlisted, or the address may be out of date."
      />
    );
  }

  return (
    <Container width="content" className="py-10 print:py-0">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Button asChild variant="ghost" size="sm" className="-ms-3">
          <Link href={`/scholars/${scholar.slug}`}>
            <ArrowLeft aria-hidden="true" />
            Back to profile
          </Link>
        </Button>
        <PrintButton />
      </div>

      <ResumeDocument scholar={scholar} />
    </Container>
  );
}
