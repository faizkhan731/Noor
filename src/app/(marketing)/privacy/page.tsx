import type { Metadata } from 'next';

import { siteConfig } from '@/config/site';
import { LegalDocument, type LegalHeading } from '@/features/marketing/components/legal-document';
import { PageHeader } from '@/shared/layout/page-header';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'What Noor collects, why, who can see it, and how to have it deleted.',
};

const HEADINGS: LegalHeading[] = [
  { id: 'collect', label: 'What we collect' },
  { id: 'who-can-see', label: 'Who can see what' },
  { id: 'children', label: 'Children’s data' },
  { id: 'retention', label: 'How long we keep it' },
  { id: 'rights', label: 'Your rights' },
  { id: 'what-we-do-not-do', label: 'What we do not do' },
];

export default function PrivacyPage() {
  return (
    <>
      <PageHeader
        overline="Legal"
        title="Privacy policy"
        description="Written to be read, not to be survived. If anything here is unclear, that is a fault we want to fix."
      />

      {/*
          Stated plainly rather than buried. A privacy policy that has not been
          reviewed by a lawyer but is presented as final is worse than one that
          admits its status — especially for a platform handling minors' data.
        */}
      <LegalDocument
        headings={HEADINGS}
        notice={
          <p>
            <strong className="text-foreground">Draft — pending legal review.</strong> This document
            describes what the platform actually does technically, and it is accurate on that. It
            has not yet been reviewed by a qualified data-protection lawyer, and must be before Noor
            accepts real user data. It is not yet a binding legal instrument.
          </p>
        }
      >
        <h2 id="collect">What we collect</h2>
        <ul>
          <li>
            <strong>Account:</strong> your name, email address, and — if you provide it — your phone
            number, date of birth and gender.
          </li>
          <li>
            <strong>Scholar profiles:</strong> everything you choose to publish, plus the
            certificates and identity documents you submit for verification.
          </li>
          <li>
            <strong>Activity:</strong> enquiries you send or receive, messages within a booking,
            reviews you write, and bookmarks.
          </li>
          <li>
            <strong>Technical:</strong> basic request logs for security and abuse prevention. IP
            addresses used for rate limiting are stored as a salted hash, never in the clear.
          </li>
        </ul>

        <h2 id="who-can-see">Who can see what</h2>
        <ul>
          <li>
            <strong>Your phone and email are never public.</strong> They are not in the page HTML,
            not in any API response, and not visible to another user until a booking is accepted by
            both sides.
          </li>
          <li>
            <strong>Verification documents are private.</strong> They are stored in a private bucket
            reachable only by you and Noor’s verification staff, always through a link that expires
            in under a minute. They are never public and never cached by a CDN.
          </li>
          <li>
            <strong>Published profile content is public</strong> and indexable by search engines.
            That is the point of it, and you can unlist yourself at any moment.
          </li>
          {/*
              Disclosure of behaviour that already ships, added because it was not
              disclosed anywhere: `sendMessage` puts the first 120 characters of a
              message into the notification body, and the 0025 outbox trigger copies
              a notification's body into the email it sends. So a preview of an in-app
              message reaches an ordinary mailbox through our email provider.

              Whether it *should* is a product decision, not a defect — a bare "you
              have a new message" is better data minimisation and worse for the
              response times a marketplace lives on — and it is not one to make
              silently in a code change. What is not defensible is doing it without
              saying so, so this says so.
            */}
          <li>
            <strong>Email notifications include a short preview.</strong> When someone messages you
            on Noor we send one email — at most one every thirty minutes — and it contains the first
            line or so of what they wrote, so that you can judge whether it needs you now. That
            means a fragment of the message reaches your mail provider as well as your Noor inbox.
            If a phone number or email address was hidden from the message, the notification says so
            instead of quoting it. You can turn these emails off in your notification settings.
          </li>
        </ul>

        <h2 id="children">Children’s data</h2>
        <p>
          Noor accounts are for adults. We do not knowingly collect data about a child. When a
          parent arranges tuition for a child, we ask only what the engagement requires and we do
          not ask for the child’s name, photograph or date of birth.
        </p>

        <h2 id="retention">How long we keep it</h2>
        <ul>
          <li>Account and profile data: while your account exists.</li>
          <li>Verification documents: for the life of the verification, then deleted.</li>
          <li>Booking and message records: retained for dispute and safeguarding purposes.</li>
          {/*
              The `contact_messages` retention gap, stated rather than quietly carried.
              Migration 0035 deliberately has no foreign key to `profiles`, so
              `erase_account()` does not reach a contact message — which is correct for
              a safeguarding disclosure and needed saying for the rest.
            */}
          <li>
            Messages you send us through the contact form: kept as correspondence with Noor, which
            means we keep them even if you later close your account. They are not linked to your
            account record, and we cannot always tell a safeguarding disclosure from a general
            question until we have read it.
          </li>
          <li>
            Moderation and safeguarding records: retained after account deletion where we have a
            legitimate safeguarding interest in doing so.
          </li>
        </ul>

        <h2 id="rights">Your rights</h2>
        <p>
          You can access, correct, export or delete your data. Unlisting is instant and self-serve
          and needs nobody’s approval. Full erasure is a request we act on, with the safeguarding
          exception noted above. Write to{' '}
          <a href={`mailto:${siteConfig.contactEmail}`}>{siteConfig.contactEmail}</a>.
        </p>

        <h2 id="what-we-do-not-do">What we do not do</h2>
        <ul>
          <li>We do not sell your data, and we do not share it with advertisers.</li>
          <li>We do not put personal data in URLs or query strings.</li>
          <li>We do not use tracking cookies for advertising.</li>
        </ul>
      </LegalDocument>
    </>
  );
}
