import type { Metadata } from 'next';

import { siteConfig } from '@/config/site';
import { LegalDocument, type LegalHeading } from '@/features/marketing/components/legal-document';
import { PageHeader } from '@/shared/layout/page-header';

export const metadata: Metadata = {
  title: 'Terms of use',
  description: 'The rules of using Noor, what we are responsible for, and what we are not.',
};

const HEADINGS: LegalHeading[] = [
  { id: 'what-noor-is', label: 'What Noor is' },
  { id: 'verification', label: 'What verification means' },
  { id: 'safeguarding', label: 'Safeguarding' },
  { id: 'money', label: 'Money' },
  { id: 'conduct', label: 'Conduct' },
  { id: 'accounts', label: 'Accounts and removal' },
  { id: 'liability', label: 'Liability' },
];

export default function TermsPage() {
  return (
    <>
      <PageHeader
        overline="Legal"
        title="Terms of use"
        description="Short, and in plain language. The limits of what Noor promises matter as much as the promises."
      />

      <LegalDocument
        headings={HEADINGS}
        notice={
          <p>
            <strong className="text-foreground">Draft — pending legal review.</strong> These terms
            describe how the platform is intended to operate. They must be reviewed by a qualified
            lawyer before Noor operates publicly, and are not yet an enforceable agreement.
          </p>
        }
      >
        <h2 id="what-noor-is">What Noor is</h2>
        <p>
          Noor introduces members of the community to Islamic scholars and teachers, and verifies
          the documents those scholars present. We are an introduction and verification service. We
          are not the employer of any scholar, and we are not a party to whatever you agree between
          you.
        </p>

        <h2 id="verification">What verification means, and what it does not</h2>
        <p>
          A Sanad badge means a member of Noor’s staff examined the stated documents and, where
          possible, checked them against the issuing institution, on the date shown. It is{' '}
          <strong>not</strong> a warranty of a person’s character, competence, or fitness for your
          particular need, and it is not a religious endorsement of any kind. You remain responsible
          for your own judgement — meet people, ask for references, and satisfy yourself.
        </p>

        <h2 id="safeguarding">Safeguarding</h2>
        <ul>
          <li>
            Services involving children may only be listed by scholars who have completed document
            verification.
          </li>
          <li>
            Every teaching profile states whether they teach girls, boys or both. Misrepresenting
            this is grounds for immediate removal.
          </li>
          <li>
            Verification is a documentary check. It is <strong>not</strong> a criminal-records
            check, and it must not be treated as one. Supervising an adult who teaches your child in
            your home remains your responsibility.
          </li>
          <li>
            Concerns about a child’s safety go to a restricted queue and may be referred to the
            appropriate authorities.
          </li>
        </ul>

        <h2 id="money">Money</h2>
        <p>
          You pay the scholar directly. Noor records the amount you agreed so that both sides have
          the same written record. We do not hold funds, process payments, guarantee payment, or
          arbitrate financial disputes.
        </p>

        <h2 id="conduct">Conduct</h2>
        <ul>
          <li>Give accurate information about yourself and your qualifications.</li>
          <li>Do not misuse contact details obtained here, and do not scrape the site.</li>
          <li>
            Do not post reviews for engagements that did not happen. The platform prevents this
            structurally, and attempts to work around it will end your account.
          </li>
          <li>Treat people with the adab this subject deserves.</li>
        </ul>

        <h2 id="accounts">Accounts and removal</h2>
        <p>
          You may unlist or delete your account at any time. We may suspend an account for a breach
          of these terms, for suspected document forgery, or where there is a safeguarding concern.
          A decision on verification may be appealed once by writing to{' '}
          <a href={`mailto:${siteConfig.contactEmail}`}>{siteConfig.contactEmail}</a>.
        </p>

        <h2 id="liability">Liability</h2>
        <p>
          Noor provides the platform as it is. We are not liable for the conduct, quality or outcome
          of any engagement arranged through it. Nothing here excludes liability that cannot
          lawfully be excluded.
        </p>
      </LegalDocument>
    </>
  );
}
