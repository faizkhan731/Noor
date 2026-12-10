'use client';

import '@/lib/validation/zod-browser';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { CheckCircle2, Loader2, Send, ShieldAlert } from 'lucide-react';

import { siteConfig } from '@/config/site';
import { Turnstile } from '@/shared/forms/turnstile';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Input, Label, Select, Textarea } from '@/shared/ui/field';

import { submitContactForm } from '../actions';
import { CONTACT_TOPICS, contactFormSchema, type ContactTopic } from '../schemas';

/**
 * The contact composer (PRD C11).
 *
 * What this replaces is worth stating: a card of inputs with no `<form>` element,
 * a permanently `disabled` submit, and a line of copy explaining that "sending is
 * disabled until the protected submission endpoint ships" — on a page whose left
 * column promises that a safeguarding concern is "read the same day".
 *
 * Three things it has to get right:
 *
 *  - **Validate on both sides from one schema.** `contactFormSchema` is the same
 *    object the action parses, so the messages a user sees locally are the messages
 *    the server would have produced (docs/08 §7).
 *  - **Turnstile is required, and its token is single-use.** `resetSignal` is bumped
 *    after every attempt: a second send that replayed a spent token would be
 *    rejected by the server with an error indistinguishable from a real bot check.
 *  - **Never lose the message.** On failure the text stays in the field. Someone who
 *    has just written three paragraphs about their child does not write them twice.
 */

/** `undefined` means Turnstile is not configured, so the form must not wait for it. */
const TURNSTILE_CONFIGURED = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

export function ContactForm() {
  const [topic, setTopic] = useState<ContactTopic>('support');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  /** The honeypot. Never labelled, never focusable, never read by a human. */
  const [company, setCompany] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [sentTopic, setSentTopic] = useState<ContactTopic | null>(null);

  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [pending, startTransition] = useTransition();

  const submit = () => {
    setError(null);
    setFieldErrors({});

    const parsed = contactFormSchema.safeParse({
      topic,
      name,
      email,
      message,
      company,
      turnstileToken: turnstileToken ?? undefined,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || '_';
        next[key] ??= issue.message;
      }
      // A stuffed honeypot must not explain itself. Report nothing specific and
      // let the submission appear to fail generically.
      if (next.company) {
        setError('We could not send that. Please try again.');
        setFieldErrors({});
        return;
      }
      setFieldErrors(next);
      return;
    }

    startTransition(async () => {
      const result = await submitContactForm(parsed.data);

      // Whatever happened, the token that was just spent is spent.
      setTurnstileReset((n) => n + 1);

      if (!result.ok) {
        setFieldErrors(
          Object.fromEntries(
            Object.entries(result.error.fields ?? {}).map(([k, v]) => [k, v[0] ?? '']),
          ),
        );
        setError(result.error.message);
        return;
      }

      setSentTopic(result.data.topic);
      setMessage('');
    });
  };

  if (sentTopic) {
    return (
      <Card variant="raised" frame="gold">
        <CardContent className="flex flex-col gap-4 p-7 sm:p-9">
          <div className="flex items-start gap-3">
            <CheckCircle2
              className="mt-0.5 size-5 shrink-0 text-[var(--success-text)]"
              aria-hidden="true"
            />
            <div>
              {/* A live region, because the form it replaces has just been removed
                  from the page and a screen-reader user would otherwise be told
                  nothing at all. */}
              <p className="font-medium" role="status">
                Your message has reached us
              </p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {sentTopic === 'safeguarding'
                  ? 'It has gone to a restricted queue that only Noor administrators can read, and it is read the same day. If a child is in immediate danger, please contact your local authorities as well — we are not an emergency service.'
                  : 'We read everything sent here and reply to the address you gave us. Verification appeals are answered within two working days.'}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() => setSentTopic(null)}
          >
            Send another message
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card variant="raised" frame="gold">
      <CardContent className="p-6 sm:p-9">
        <div className="mb-7 flex flex-col gap-2 border-b border-border pb-6">
          <p className="type-overline">Write to us</p>
          <h2 className="type-h2">Send a message</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            A person reads it and replies to the address you give.
          </p>
        </div>
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          // Native validation off: the schema above is the single source of the
          // rules, and two validators disagreeing is worse than one.
          noValidate
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="contact-name">Your name</Label>
              <Input
                className="min-h-14 text-lg"
                id="contact-name"
                name="name"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? 'contact-name-error' : undefined}
              />
              {fieldErrors.name && (
                <p id="contact-name-error" className="text-sm text-[var(--danger-text)]">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="contact-email">Email</Label>
              <Input
                className="min-h-14 text-lg"
                id="contact-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={254}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? 'contact-email-error' : undefined}
              />
              {fieldErrors.email && (
                <p id="contact-email-error" className="text-sm text-[var(--danger-text)]">
                  {fieldErrors.email}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="contact-topic">What is this about?</Label>
            <Select
              className="min-h-14 text-lg"
              id="contact-topic"
              name="topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value as ContactTopic)}
            >
              {CONTACT_TOPICS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
            {topic === 'safeguarding' && (
              <p className="mt-1 flex items-start gap-2 text-sm text-[var(--danger-text)]">
                <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>
                  This goes to a restricted queue only Noor administrators can read, and is kept
                  even if you later ask us to delete your data. If a child is in immediate danger,
                  contact your local authorities first.
                </span>
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="contact-message">Message</Label>
            <Textarea
              className="text-lg"
              id="contact-message"
              name="message"
              rows={6}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={4000}
              placeholder="What happened, who was involved, and what you would like us to do."
              aria-invalid={Boolean(fieldErrors.message)}
              aria-describedby={fieldErrors.message ? 'contact-message-error' : undefined}
            />
            {fieldErrors.message && (
              <p id="contact-message-error" className="text-sm text-[var(--danger-text)]">
                {fieldErrors.message}
              </p>
            )}
          </div>

          {/*
            The honeypot (PRD C11).

            `aria-hidden` plus `tabIndex={-1}` keeps it out of the accessibility
            tree and out of the tab order, so no assistive technology ever offers
            it; `hidden` alone would be enough for sight but some bots skip
            display:none fields, and this one is meant to be filled in.
            `autoComplete="off"` stops a browser helpfully populating it and
            locking a real person out of the form.
          */}
          <div className="sr-only" aria-hidden="true">
            <label htmlFor="contact-company">Company (leave this empty)</label>
            <input
              id="contact-company"
              name="company"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
            />
          </div>

          <Turnstile onToken={setTurnstileToken} resetSignal={turnstileReset} />

          {error && (
            <p role="alert" className="text-sm text-[var(--danger-text)]">
              {error}
            </p>
          )}

          <Button
            type="submit"
            size="xl"
            shape="pill"
            className="sm:self-start"
            // Disabled only while a request is in flight, or while a *configured*
            // Turnstile has not yet issued a token. Never disabled unconditionally
            // — a submit button that can never be pressed is what was here before.
            disabled={pending || (TURNSTILE_CONFIGURED && !turnstileToken)}
          >
            {pending ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Send aria-hidden="true" />
            )}
            Send message
          </Button>

          <p className="text-sm text-muted-foreground">
            Prefer email? Write to{' '}
            <Link
              href={`mailto:${siteConfig.contactEmail}`}
              className="text-primary underline underline-offset-4"
            >
              {siteConfig.contactEmail}
            </Link>
            . We read both.
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
