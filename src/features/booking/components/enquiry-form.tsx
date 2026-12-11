'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore, useTransition } from 'react';
import { CheckCircle2, Loader2, MessageSquare } from 'lucide-react';

import { cn } from '@/lib/utils/cn';
import {
  ENQUIRY_DRAFT_KEY,
  stashEnquiryDraft,
  type EnquiryDraft,
} from '@/shared/navigation/enquiry-draft';
import { useResilientRouter } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { Input, Label, Select, Textarea } from '@/shared/ui/field';
import { createBooking } from '../actions';

/**
 * 0 = Sunday, matching the database column and `availability_rules`. Keeping one
 * convention end to end means the .ics BYDAY mapping needs no translation table.
 */
const WEEKDAYS = [
  { value: 0, short: 'Sun', long: 'Sunday' },
  { value: 1, short: 'Mon', long: 'Monday' },
  { value: 2, short: 'Tue', long: 'Tuesday' },
  { value: 3, short: 'Wed', long: 'Wednesday' },
  { value: 4, short: 'Thu', long: 'Thursday' },
  { value: 5, short: 'Fri', long: 'Friday' },
  { value: 6, short: 'Sat', long: 'Saturday' },
] as const;

type ServiceOption = { id: number; name: string; involvesMinors: boolean };

/**
 * Where a draft waits while the visitor signs in — or, written by the requests
 * board, the enquiry a seeker is about to send someone who replied to them.
 */
const DRAFT_KEY = ENQUIRY_DRAFT_KEY;

type Draft = EnquiryDraft;

/**
 * The raw stashed draft, as an external store.
 *
 * **Not** read in a `useState` initializer, which is what this used to do. On a
 * full document load the server renders an empty form (it has no
 * sessionStorage), the client's initializer read the draft and rendered a filled
 * one, and React threw away the server HTML with error #418 — and because the
 * initializer had already `removeItem`-ed the draft, the client re-render after
 * the mismatch found nothing and the visitor's message was gone.
 *
 * `useSyncExternalStore` renders the server snapshot (`null`) during hydration,
 * so the first client render matches the server byte for byte, then re-renders
 * with the real value. The snapshot is the raw string, which is referentially
 * stable between reads, so React does not see a change on every render.
 * Nothing in the same tab emits a `storage` event, so there is nothing to
 * subscribe to: the value is read once on mount, and again on any re-render.
 */
const noSubscription = () => () => {};
const readRawDraft = (): string | null => {
  try {
    return sessionStorage.getItem(DRAFT_KEY);
  } catch {
    // Private mode can refuse storage access outright.
    return null;
  }
};
const serverDraft = (): string | null => null;

/** A draft for this scholar, or null. A corrupt draft simply yields an empty form. */
function parseDraft(raw: string | null, slug: string): Draft | null {
  if (!raw) return null;
  try {
    const draft = JSON.parse(raw) as Draft;
    return draft.slug === slug ? draft : null;
  } catch {
    return null;
  }
}

/**
 * Enquiry composer.
 *
 * The behaviour that matters most here is what happens to an unauthenticated
 * visitor: they type two hundred words, press send, and are asked to sign in.
 * If that message is gone when they come back, they do not write it again —
 * they leave. So the draft is stashed before the redirect and restored after
 * (docs/03 UF-1).
 *
 * sessionStorage rather than a server-side stash: the draft never leaves the
 * device, needs no schema, and expires naturally with the tab. The trade-off is
 * that it does not survive switching browsers — acceptable, because the
 * auth detour happens in the same tab.
 */
export function EnquiryForm({
  scholarSlug,
  scholarName,
  services,
  canBook,
}: {
  scholarSlug: string;
  scholarName: string;
  services: ServiceOption[];
  canBook: boolean;
}) {
  const router = useRouter();
  // Push and replace go through the guarded navigator: a programmatic
  // navigation on Next 16.2.12 sometimes never commits, which would leave the
  // reader on the form they just submitted with no sign anything happened.
  // See `shared/navigation/resilient-router.ts`.
  const nav = useResilientRouter();
  const [serviceId, setServiceId] = useState(services[0]?.id.toString() ?? '');
  const [mode, setMode] = useState('online');
  const [startsOn, setStartsOn] = useState('');
  const [repeats, setRepeats] = useState<number[]>([]);
  const [repeatsUntil, setRepeatsUntil] = useState('');
  const [message, setMessage] = useState('');

  /*
    Restoring the draft — after hydration, without a mismatch, without losing it.

    `rawDraft` is null on the server and during hydration, then the stored value.
    When it first differs from what was last considered, the fields are set
    *during render* (React's documented "adjust state on a prop change" pattern),
    which needs no effect and costs no extra commit. `considered` is what stops
    that from looping. The draft is removed from storage only in the effect
    below, after a commit that already shows it — so a re-render that discards
    work can never discard the draft with it.
  */
  const rawDraft = useSyncExternalStore(noSubscription, readRawDraft, serverDraft);
  const [considered, setConsidered] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  if (rawDraft !== null && rawDraft !== considered) {
    setConsidered(rawDraft);
    const draft = parseDraft(rawDraft, scholarSlug);
    if (draft) {
      if (services.some((svc) => svc.id.toString() === draft.serviceId)) {
        setServiceId(draft.serviceId);
      }
      setMode(draft.mode || 'online');
      setStartsOn(draft.startsOn ?? '');
      setMessage(draft.message ?? '');
      setRestored(true);
    }
  }

  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      // Storage refused: the draft stays, and is restored once more next time.
    }
  }, [restored]);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const stashAndSignIn = () => {
    // Private mode can refuse storage. Losing the draft is bad but blocking
    // sign-in over it would be worse, so this never throws.
    stashEnquiryDraft({ slug: scholarSlug, serviceId, mode, startsOn, message });
    nav.push(`/login?next=${encodeURIComponent(`/scholars/${scholarSlug}`)}`);
  };

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const result = await createBooking({
        scholarSlug,
        serviceId: Number(serviceId),
        mode: mode as 'online' | 'offline',
        startsOn: startsOn || null,
        // Sent only when it means something. An empty selection is a one-off,
        // and the schema rejects an empty array rather than treating it as one.
        recursWeeklyOn: startsOn && repeats.length > 0 ? repeats : null,
        recursUntil: startsOn && repeats.length > 0 && repeatsUntil ? repeatsUntil : null,
        message,
      });

      if (!result.ok) {
        // Signed out. The action is the authority on that, rather than a
        // `getCurrentUser()` at render time — awaiting the session here would
        // put this form behind a Suspense boundary and cost the profile page its
        // static shell. Costs a signed-out visitor one round trip instead.
        //
        // (An earlier version of this comment blamed a framework hydration bug.
        // There wasn't one — see ADR-003, withdrawn. The reason above is the
        // real and still-sufficient one.)
        if (result.error.code === 'UNAUTHENTICATED') {
          stashAndSignIn();
          return;
        }
        setError(result.error.fields?.message?.[0] ?? result.error.message);
        return;
      }
      setSent(result.data.reference);
      setMessage('');
      // Left as a bare refresh on purpose. The confirmation panel is local state,
      // so the seeker sees the outcome whether or not the router commits — unlike
      // every other mutation in the product, which is why this one needs no
      // watchdog (`shared/navigation/resilient-router.ts`).
      router.refresh();
    });
  };

  if (sent) {
    return (
      <div role="status" className="flex enter-fade-up flex-col items-start gap-3">
        <span className="grid size-11 place-items-center rounded-full bg-primary-subtle text-primary-subtle-foreground">
          <CheckCircle2 className="size-5" aria-hidden="true" />
        </span>
        <p className="font-display text-xl leading-snug">Your enquiry is on its way</p>
        <div className="flex flex-col gap-2">
          <p className="text-lg font-semibold">What happens next</p>
          <ol className="flex list-decimal flex-col gap-2 ps-6 text-lg leading-relaxed text-muted-foreground marker:font-semibold marker:text-foreground">
            <li>{scholarName} has been told about your enquiry.</li>
            <li>
              They accept or decline. They have 14 days to reply, and we tell you as soon as they
              do.
            </li>
            <li>
              Once they accept, you can message them and join video lessons, and your contact
              details are shared. Until then, neither of you sees the other’s phone or email.
            </li>
          </ol>
        </div>
        <p className="rounded-md bg-surface-sunken px-2 py-1 font-mono text-base text-subtle-foreground">
          Reference {sent}
        </p>
        <Button asChild variant="neutral" size="md" className="mt-1">
          <Link href="/dashboard/requests">View my enquiries</Link>
        </Button>
      </div>
    );
  }

  if (!canBook) {
    return (
      <p className="rounded-lg border border-border bg-surface-sunken p-4 text-base leading-relaxed text-muted-foreground">
        This scholar is not accepting enquiries at the moment.
      </p>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="flex flex-col gap-2">
        <Label className="text-lg" htmlFor="service">
          What do you need?
        </Label>
        <Select
          id="service"
          value={serviceId}
          onChange={(e) => setServiceId(e.target.value)}
          className="h-11 h-14 text-base"
        >
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label className="text-lg" htmlFor="mode">
            Format
          </Label>
          <Select
            id="mode"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            className="h-11 h-14 text-base"
          >
            <option value="online">Online</option>
            <option value="offline">In person</option>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label className="text-lg" htmlFor="startsOn">
            Ideally starting
          </Label>
          <Input
            id="startsOn"
            type="date"
            value={startsOn}
            onChange={(e) => setStartsOn(e.target.value)}
            className="h-11 h-14 text-base"
          />
        </div>
      </div>

      {/*
        Most of what gets arranged here repeats — a hifz class on set evenings,
        Tarawih through Ramadan. Offered only once a start date exists, because a
        pattern with nothing to recur from is rejected by the database anyway.

        A fieldset with real checkboxes rather than a custom widget: seven toggles
        do not justify inventing keyboard semantics, and `legend` gives the group
        an accessible name that a div with aria-label could not carry.
      */}
      {startsOn && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-base font-medium">Repeats weekly on</legend>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAYS.map((day) => {
              const on = repeats.includes(day.value);
              return (
                <label
                  key={day.value}
                  className={cn(
                    'grid h-9 min-w-11 cursor-pointer place-items-center rounded-full border px-3 text-base font-medium transition-colors',
                    'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus-ring)]',
                    on
                      ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                      : 'border-border-strong bg-surface text-subtle-foreground hover:border-primary/40 hover:text-foreground',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() =>
                      setRepeats((prev) =>
                        prev.includes(day.value)
                          ? prev.filter((d) => d !== day.value)
                          : [...prev, day.value],
                      )
                    }
                    className="sr-only"
                  />
                  <span className="sr-only">{day.long}</span>
                  <span aria-hidden="true">{day.short}</span>
                </label>
              );
            })}
          </div>

          {repeats.length > 0 && (
            <div className="mt-2 flex flex-col gap-2">
              <Label className="text-lg" htmlFor="repeatsUntil">
                Until (optional)
              </Label>
              <Input
                id="repeatsUntil"
                type="date"
                min={startsOn}
                value={repeatsUntil}
                onChange={(e) => setRepeatsUntil(e.target.value)}
                className="h-11 h-14 text-base"
              />
              <p className="text-base text-muted-foreground">
                Leave blank for an open-ended arrangement. Either way this is a proposal — the
                scholar confirms the schedule when they accept.
              </p>
            </div>
          )}
        </fieldset>
      )}

      <div className="flex flex-col gap-2">
        <Label className="text-lg" htmlFor="message">
          Your message
        </Label>
        <Textarea
          id="message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={5}
          maxLength={2000}
          placeholder="Who the lessons are for, roughly when suits you, and anything the scholar should know."
          required
        />
        <p className="text-base text-muted-foreground">
          Do not include your phone number — it is shared automatically once {scholarName} accepts.
        </p>
      </div>

      {error && (
        <p role="alert" className="text-base text-[var(--danger-text)]">
          {error}
        </p>
      )}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : (
          <MessageSquare aria-hidden="true" />
        )}
        Send enquiry
      </Button>

      {/* Shown to everyone, because the form no longer knows who is signed in.
          Reassurance costs a signed-in reader one line; a signed-out one who
          did not know would abandon a half-written message. */}
      <p className="text-center text-base text-muted-foreground">
        If you are not signed in yet, your message is kept while you do.
      </p>
    </form>
  );
}
