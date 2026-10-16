import type { Metadata } from 'next';
import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';

import { siteConfig } from '@/config/site';
import { LegalDocument, type LegalHeading } from '@/features/marketing/components/legal-document';
import { PageHeader } from '@/shared/layout/page-header';

export const metadata: Metadata = {
  title: 'Safeguarding policy',
  description:
    'How Noor protects children and vulnerable adults: verification before contact with minors, what we check, and how to raise a concern.',
  alternates: { canonical: '/safeguarding' },
};

const HEADINGS: LegalHeading[] = [
  { id: 'before-teaching', label: 'Before anyone teaches a child' },
  { id: 'checking', label: 'What checking means' },
  { id: 'contact-details', label: 'Contact details' },
  { id: 'raising-a-concern', label: 'Raising a concern' },
  { id: 'reports', label: 'What we do with a report' },
  { id: 'scholars', label: 'What we ask of scholars' },
  { id: 'families', label: 'What we ask of families' },
];

/**
 * The policy behind PRD TS-2.
 *
 * A large share of what this marketplace arranges is a scholar teaching a child,
 * often alone, often in the family home. That fact should be visible on the site
 * rather than implied by a badge, because the people who need to read it —
 * parents, and masjid committees hiring on a community's behalf — are the ones
 * least likely to go looking for it.
 *
 * Every rule stated here is enforced in the database, not in the interface. The
 * page says where.
 */
export default function SafeguardingPage() {
  return (
    <>
      <PageHeader
        overline="Legal"
        title="Safeguarding policy"
        description="Much of what is arranged here is an adult teaching a child, often one to one, often at home. This is what we do about that."
      />

      <LegalDocument
        headings={HEADINGS}
        notice={
          <p>
            This policy is written by the team building Noor and has not yet been reviewed by a
            qualified safeguarding professional. That review is required before Noor operates at
            scale, and it is tracked as launch work rather than quietly deferred.
          </p>
        }
        footer={
          <div className="mt-14 flex items-start gap-3 rounded-xl border border-[var(--color-danger)]/30 p-5 text-sm leading-relaxed">
            <ShieldAlert
              className="mt-0.5 size-5 shrink-0 text-[var(--danger-text)]"
              aria-hidden="true"
            />
            <p className="text-subtle-foreground">
              <span className="font-medium text-foreground">
                In an emergency, do not wait for us.
              </span>{' '}
              Police 112 · Childline India 1098.
            </p>
          </div>
        }
      >
        <h2 id="before-teaching">What we do before anyone teaches a child</h2>
        <p>
          A service is marked on Noor as <em>involving minors</em> — Qur’an teaching, hifz, tajweed,
          home tuition, and anything else aimed at children. A scholar cannot offer one of those
          services publicly until their documents have been checked by a person at Noor.
        </p>
        <p>
          This is not a setting in the interface that could be got around by a bug in a form. The
          single database function every search runs through withholds services involving minors
          from any scholar below <code>document_verified</code>, and a test fails the build if that
          stops being true. The same rule is re-checked when an enquiry is created, because an
          enquiry is built from an identifier the browser supplied.
        </p>

        <h2 id="checking">What checking actually means</h2>
        <p>
          We read the certificates a scholar submits and confirm they are legible, that the name
          matches the account, and that the issuing institution exists and is reachable. Where an
          institution is in our registry, we confirm the record with them directly.
        </p>
        <p>
          <strong>We do not perform criminal record checks.</strong> India has no equivalent of an
          enhanced DBS check available to a private platform, and we will not imply a level of
          assurance we cannot deliver. A verified badge on Noor means specific documents were
          examined on a stated date. It is not a character reference, and it is not a substitute for
          the ordinary precautions a parent would take with any tutor: meeting first, teaching in a
          room others pass through, and staying nearby.
        </p>
        <p>
          Verification also expires. When a document behind a badge passes its expiry date, the
          badge is removed automatically and the scholar is asked for a current copy — because a
          check from three years ago says nothing about today.
        </p>

        <h2 id="contact-details">Contact details</h2>
        <p>
          Neither party sees the other’s phone number or email until a booking has been accepted.
          Before that, messages pass through Noor with contact details automatically removed. This
          is the database’s behaviour, not a rule the interface politely follows.
        </p>

        <h2 id="raising-a-concern">Raising a concern</h2>
        <p>
          Any listing, message or review on Noor can be reported. Reports that concern the safety of
          a child or a vulnerable adult are separated from ordinary moderation and go to a named
          person, not a queue.
        </p>
        <p>
          <strong>
            If a child is in immediate danger, contact the police on 112 or Childline India on 1098
            first.
          </strong>{' '}
          Noor is not an emergency service and cannot act at that speed. Tell us afterwards so we
          can remove the listing and preserve the records.
        </p>
        <p>
          Otherwise, write to{' '}
          <a href={`mailto:safeguarding@${new URL(siteConfig.url).hostname}`}>
            safeguarding@{new URL(siteConfig.url).hostname}
          </a>
          . We aim to acknowledge within one working day.
        </p>

        <h2 id="reports">What we do with a report</h2>
        <ul>
          <li>
            A listing can be suspended immediately, before any investigation, if a concern is
            credible. We would rather wrongly suspend a listing for a week than leave a credible
            concern live while we deliberate.
          </li>
          <li>Suspension signs the account out everywhere and hides the profile.</li>
          <li>
            Safeguarding records are <strong>never deleted on request.</strong> Someone who closes
            their Noor account has their personal data erased, but a report about them survives,
            with the reporter’s identity detached. This is the one carve-out in our{' '}
            <Link href="/privacy">deletion policy</Link> and it is deliberate.
          </li>
        </ul>

        <h2 id="scholars">What we ask of scholars</h2>
        <ul>
          <li>Teach in a space where another adult can see or hear, wherever possible.</li>
          <li>
            Keep arrangements on Noor until a booking is accepted, so there is a record if anything
            goes wrong.
          </li>
          <li>Tell us if your circumstances change in a way that affects a check we have made.</li>
        </ul>

        <h2 id="families">What we ask of families</h2>
        <ul>
          <li>Meet before the first lesson, and stay in the house during it.</li>
          <li>
            Read what the badge actually says. “Certificates checked on 12 March” is a different
            claim from “safe”, and we word it that way on purpose.
          </li>
          <li>Tell us about anything that felt wrong, even if you are not sure.</li>
        </ul>
      </LegalDocument>
    </>
  );
}
