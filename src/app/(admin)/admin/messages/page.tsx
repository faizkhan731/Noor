import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CheckCircle2, Mail, ShieldAlert } from 'lucide-react';

import { ContactActions } from '@/features/moderation/components/contact-actions';
import { getContactMessages } from '@/features/moderation/queries';
import { requireStaff } from '@/lib/auth/guards';
import { formatDayShort } from '@/lib/format/date';
import { DashboardHeader } from '@/shared/layout/page-header';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';

import {
  CardStack,
  CardStackSkeleton,
  EmptyState,
  HeaderSkeleton,
  StackItem,
} from '../../../(dashboard)/_components/work-surface';

export const metadata: Metadata = {
  title: 'Contact inbox',
  robots: { index: false, follow: false },
};

const TOPIC_LABEL: Record<string, string> = {
  support: 'Support',
  safeguarding: 'Safeguarding',
  verification: 'Verification',
  press: 'Press',
};

/**
 * The contact inbox.
 *
 * Built in the same change as the form itself, because a form whose messages
 * nobody can read is not a finished feature — and because the notification the
 * trigger fans out to staff links here. Two notification URLs in this codebase
 * pointed at routes that did not exist (`/dashboard/reviews` and
 * `/dashboard/enquiries/[id]`); adding a third would have been the same defect a
 * third time.
 *
 * Reachable from the sidebar (`dashboardNav`), not only by URL. The admin console
 * has already shipped orphan pages twice; a page with no link into it is a page
 * that did not ship.
 */
export default function ContactInboxPage() {
  return (
    <Suspense fallback={<InboxSkeleton />}>
      <Inbox />
    </Suspense>
  );
}

async function Inbox() {
  const ctx = await requireStaff('/admin/messages');
  const messages = await getContactMessages();

  const safeguarding = messages.filter((m) => m.topic === 'safeguarding').length;

  return (
    <>
      <DashboardHeader
        overline="Trust & safety"
        title="Contact inbox"
        description="Messages sent through the public contact form. Reply from your own mail client — Noor does not send on your behalf."
      >
        <Badge
          variant={safeguarding > 0 ? 'danger' : 'neutral'}
          size="lg"
          dot={safeguarding > 0}
        >
          {messages.length} open
          {safeguarding > 0 ? ` · ${safeguarding} safeguarding` : ''}
        </Badge>
      </DashboardHeader>

      {ctx.role === 'moderator' && (
        <p className="mb-6 text-sm text-muted-foreground">
          Safeguarding messages are handled by admins and are not shown here — the database refuses
          them, so this is not a display rule.
        </p>
      )}

      {messages.length === 0 ? (
        <EmptyState icon={<CheckCircle2 />} tone="success" title="Inbox clear">
          Nothing waiting. New messages arrive here and as a notification, and safeguarding ones are
          marked as such.
        </EmptyState>
      ) : (
        <CardStack>
          {messages.map((m, i) => (
            <StackItem key={m.id} index={i}>
              <Card
                className={
                  m.topic === 'safeguarding' ? 'border-[var(--color-danger)]/35' : undefined
                }
              >
                <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-medium">{m.name}</h2>
                        {m.topic === 'safeguarding' ? (
                          <Badge size="lg" variant="danger">
                            <ShieldAlert className="size-3" aria-hidden="true" />
                            Safeguarding
                          </Badge>
                        ) : (
                          <Badge size="lg" variant="neutral">
                            {TOPIC_LABEL[m.topic] ?? m.topic}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-sm break-all text-muted-foreground">{m.email}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <span className="text-sm text-muted-foreground">
                        {formatDayShort(m.createdAt)}
                      </span>
                      {/*
                        A plain mailto, with the topic in the subject. Noor holds no
                        outbound mailbox for staff replies, and inventing one would
                        mean a support conversation living in a table nobody reads.
                      */}
                      <Button asChild variant="neutral" size="sm">
                        <a
                          href={`mailto:${m.email}?subject=${encodeURIComponent(
                            `Re: your message to Noor (${TOPIC_LABEL[m.topic] ?? m.topic})`,
                          )}`}
                        >
                          <Mail aria-hidden="true" />
                          Reply
                        </a>
                      </Button>
                    </div>
                  </div>

                  <p className="max-w-prose leading-relaxed whitespace-pre-wrap text-subtle-foreground">
                    {m.message}
                  </p>

                  <div className="border-t border-border pt-4">
                    <ContactActions messageId={m.id} />
                  </div>
                </CardContent>
              </Card>
            </StackItem>
          ))}
        </CardStack>
      )}
    </>
  );
}

function InboxSkeleton() {
  return (
    <div className="flex flex-col">
      <HeaderSkeleton />
      <CardStackSkeleton cards={3} />
    </div>
  );
}
