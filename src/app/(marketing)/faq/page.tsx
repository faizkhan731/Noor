import type { Metadata } from 'next';

import { Faq } from '@/features/marketing/components/faq';
import { FAQS } from '@/features/marketing/faq-data';
import { faqPageLd, jsonLdScript } from '@/lib/seo/json-ld';
import { PageHeader } from '@/shared/layout/page-header';

export const metadata: Metadata = {
  title: 'Frequently asked questions',
  description:
    'What Sanad verification means, how contact details are protected, how reviews are kept honest, and what Noor deliberately does not do.',
};

export default function FaqPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(faqPageLd(FAQS)) }}
      />
      <PageHeader
        overline="Questions"
        title="Frequently asked questions"
        description="If something here is unclear, tell us — an answer people have to guess at is our problem, not theirs."
      />
      <Faq layout="page" />
    </>
  );
}
