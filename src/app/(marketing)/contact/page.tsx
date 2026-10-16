import type { Metadata } from 'next';
import { LifeBuoy, Mail, Phone, ShieldAlert } from 'lucide-react';

import { ContactForm } from '@/features/marketing/components/contact-form';
import { PageHeader } from '@/shared/layout/page-header';
import { Section } from '@/shared/layout/section';
import { Card, CardContent, CardIcon } from '@/shared/ui/card';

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

      <Section width="default">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.35fr] lg:gap-14">
          <div className="flex flex-col gap-8">
            <div className="flex flex-col gap-3">
              <p className="type-overline">How we can help</p>
              <p className="type-lede text-subtle-foreground">
                Choose the topic on the form and it is routed to the right person.
              </p>
            </div>

            <ul className="flex flex-col gap-4">
              {CHANNELS.map((c) => (
                <li key={c.title}>
                  <Card variant="elevated" frame="hover">
                    <CardContent className="flex items-start gap-4 p-5 sm:p-6">
                      <CardIcon>
                        <c.icon />
                      </CardIcon>
                      <div>
                        <h2 className="font-display text-xl leading-snug">{c.title}</h2>
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                          {c.body}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>

            <div className="flex flex-col gap-4 rounded-xl border border-[var(--color-danger)]/30 bg-surface p-5 text-sm leading-relaxed sm:p-6">
              <p className="flex items-start gap-2.5 text-subtle-foreground">
                <Phone
                  className="mt-0.5 size-4 shrink-0 text-[var(--danger-text)]"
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
      </Section>
    </>
  );
}
