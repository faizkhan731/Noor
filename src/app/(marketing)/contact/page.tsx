import type { Metadata } from 'next';
import { LifeBuoy, Mail, Phone, ShieldAlert } from 'lucide-react';

import { ContactForm } from '@/features/marketing/components/contact-form';
import { Band, WhiteCard } from '@/features/marketing/components/page-kit';
import { PageHeader } from '@/shared/layout/page-header';

export const metadata: Metadata = {
  title: 'Contact',
  description:
    'Get in touch with the Noor team — support, verification questions, or a safeguarding concern.',
};

const CHANNELS = [
  {
    icon: LifeBuoy,
    title: 'General support',
    body: 'Questions about your account, a booking, or how something works.',
  },
  {
    icon: ShieldAlert,
    title: 'Safeguarding concern',
    body: 'Anything involving a child’s safety. These go to a restricted queue and are read the same day.',
  },
  {
    icon: Mail,
    title: 'Verification',
    body: 'Queries about a document decision, or to appeal a rejection.',
  },
];

export default function ContactPage() {
  return (
    <>
      <PageHeader
        overline="Contact"
        title="Talk to a person"
        description="We read everything sent here. If your message concerns a child’s safety, say so in the subject and it goes to the front of the queue."
      />

      <Band>
        <div className="grid gap-10 lg:grid-cols-[1fr_1.35fr] lg:gap-14">
          <div className="flex flex-col gap-8">
            <div className="flex flex-col gap-3">
              <p className="type-overline">How we can help</p>
              <p className="text-lg leading-[1.6] text-subtle-foreground">
                Choose the topic on the form and it is routed to the right person.
              </p>
            </div>

            <ul className="flex flex-col gap-4">
              {CHANNELS.map((c) => (
                <li key={c.title}>
                  <WhiteCard className="flex items-start gap-4 p-5 sm:p-6">
                    <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary-subtle text-primary">
                      <c.icon className="size-6" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="font-display text-[22px] leading-snug font-medium text-heading">
                        {c.title}
                      </h2>
                      <p className="mt-1 text-subtle-foreground">{c.body}</p>
                    </div>
                  </WhiteCard>
                </li>
              ))}
            </ul>

            <div className="flex flex-col gap-4 rounded-[18px] border border-[var(--color-danger)]/30 bg-surface p-5 leading-relaxed sm:p-6">
              <p className="flex items-start gap-2.5 text-subtle-foreground">
                <Phone
                  className="mt-1 size-5 shrink-0 text-[var(--danger-text)]"
                  aria-hidden="true"
                />
                <span>
                  <span className="font-medium text-foreground">
                    If a child is in immediate danger,
                  </span>{' '}
                  call the police on 112 or Childline India on 1098 first. We are not an emergency
                  service.
                </span>
              </p>
            </div>
          </div>

          {/*
            A real form, posting to `submitContactForm`: rate limited (3/h/IP),
            Turnstile-protected, honeypotted, and writing to `contact_messages`
            whose only writer is that action (migration 0035). Until this shipped
            the card here had no `<form>` element at all and a permanently
            `disabled` submit — while the column to its left promised that a
            safeguarding concern is read the same day.
          */}
          <div className="lg:sticky lg:top-28 lg:self-start">
            <ContactForm />
          </div>
        </div>
      </Band>
    </>
  );
}
