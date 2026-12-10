import { Lock, Mail, Phone, ShieldCheck } from 'lucide-react';

import { formatPhone, phoneHref } from '@/lib/format/phone';
import { lockedContactCopy } from '../contact-copy';
import type { Counterparty } from '../queries';
import type { BookingStatus } from '../schemas';

/**
 * Contact details, or an explanation of why not.
 *
 * The locked state is not an error message — it is the product's promise
 * working. Saying so plainly is what makes a scholar comfortable listing and a
 * family comfortable enquiring (PRD TS-1).
 */
export function ContactPanel({
  contact,
  counterpartyName,
  viewerIsScholar,
  status,
  contactUnlocked,
}: {
  contact: Counterparty | null;
  counterpartyName: string;
  viewerIsScholar: boolean;
  /** The explanation depends on it — a declined enquiry is not "until you accept". */
  status: BookingStatus;
  contactUnlocked: boolean;
}) {
  if (!contact) {
    const copy = lockedContactCopy({ status, contactUnlocked, viewerIsScholar, counterpartyName });
    return (
      <div className="flex items-start gap-3 rounded-lg border border-border bg-surface-sunken p-4">
        <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="text-base leading-relaxed">
          <p className="font-medium text-foreground">{copy.title}</p>
          <p className="mt-1 text-muted-foreground">{copy.body}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-primary/20 bg-primary-subtle/40 p-4">
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <p className="text-base leading-relaxed">
          <span className="font-medium text-foreground">Contact details unlocked</span>
          <span className="block text-muted-foreground">
            Shared because this enquiry was accepted. Please use them only for this engagement.
          </span>
        </p>
      </div>

      <dl className="flex flex-col gap-2 text-base">
        <div className="flex items-center gap-2">
          <dt className="sr-only">Name</dt>
          <dd className="font-medium text-foreground">{contact.fullName}</dd>
        </div>
        {contact.phone && (
          <div className="flex items-center gap-2">
            <Phone className="size-4 text-muted-foreground" aria-hidden="true" />
            <dt className="sr-only">Phone</dt>
            <dd>
              <a
                href={phoneHref(contact.phone) ?? undefined}
                className="text-primary underline underline-offset-4"
              >
                {formatPhone(contact.phone)}
              </a>
            </dd>
          </div>
        )}
        {contact.email && (
          <div className="flex items-center gap-2">
            <Mail className="size-4 text-muted-foreground" aria-hidden="true" />
            <dt className="sr-only">Email</dt>
            <dd>
              <a
                href={`mailto:${contact.email}`}
                className="break-all text-primary underline underline-offset-4"
              >
                {contact.email}
              </a>
            </dd>
          </div>
        )}
        {!contact.phone && (
          <p className="text-base text-muted-foreground">
            They have not added a phone number — email is the way to reach them.
          </p>
        )}
      </dl>
    </div>
  );
}
