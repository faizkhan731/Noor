'use client';

import { useEffect, useId, useState, useSyncExternalStore, useTransition } from 'react';
import { Flag, Loader2, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';

import { cn } from '@/lib/utils/cn';
import { useResilientRouter } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { Label, Select, Textarea } from '@/shared/ui/field';

import { reportSubject } from '../actions';
import { REPORT_SUBJECT_NOUNS, type ReportSubjectType } from '../report-subjects';

/**
 * "Report this" — PRD TS-5.
 *
 * TS-5 is a P0 trust-and-safety requirement: *every profile, review and message
 * has a report affordance routed to moderation.* The server half has been
 * complete since M6 — `reportSubject`, the `reports` table with its RLS policy
 * and its grant, the admin-only safeguarding partition, `resolve_report()`, the
 * queue at `/admin/reports`, and a runbook naming the SLA. What did not exist was
 * a single control anywhere in the product that called it, so the queue could
 * never receive a row and the safeguarding partition guarded an empty table. On a
 * platform that puts adults in front of children, an abuse channel that exists
 * only in the schema is worse than none, because the moderation runbook assumes
 * it works.
 *
 * An inline disclosure rather than a modal, matching `SuspendControl`: a portal
 * would be one more thing to trap focus in correctly, and the reading order and
 * the tab order stay identical when the form opens in place.
 *
 * Routing is decided here from the reason the reporter picked, never by a
 * moderator noticing later — `safeguarding` sets `is_safeguarding`, which RLS
 * then makes visible to `admin` only (migration 0006).
 */

const REASONS = [
  { value: 'safeguarding', label: 'A child’s safety is at risk' },
  { value: 'impersonation', label: 'Impersonation or fake credentials' },
  { value: 'abusive', label: 'Abusive, threatening or offensive' },
  { value: 'contact_evasion', label: 'Pushing to move off Noor, or asking for money' },
  { value: 'spam', label: 'Spam or advertising' },
  { value: 'inaccurate', label: 'Misleading or inaccurate information' },
  { value: 'other', label: 'Something else' },
] as const;

type Reason = (typeof REASONS)[number]['value'];

/** Where a report waits while the reporter signs in. */
const DRAFT_KEY = 'noor:report-draft';

type Draft = { subjectType: string; subjectId: string; reason: Reason; details: string };

/**
 * The raw stashed report, as an external store — the same mechanism as the
 * enquiry composer's draft (docs/03 UF-1): someone who has just typed out what
 * happened to their daughter will not type it a second time.
 *
 * Not read in a `useState` initializer, which is what this used to do: on a full
 * document load the server rendered the closed control, the client initializer
 * read the draft and rendered the open form, React discarded the server HTML
 * with error #418, and the initializer had already removed the draft — so the
 * report was lost exactly when it mattered. `useSyncExternalStore` renders the
 * server snapshot (`null`) while hydrating and the stored value straight after,
 * so the two renders match and the restore happens on the client only.
 */
const noSubscription = () => () => {};
const readRawDraft = (): string | null => {
  try {
    return sessionStorage.getItem(DRAFT_KEY);
  } catch {
    return null;
  }
};
const serverDraft = (): string | null => null;

/** A report for this subject, or null. A corrupt draft yields an empty form. */
function parseDraft(raw: string | null, subjectType: string, subjectId: string): Draft | null {
  if (!raw) return null;
  try {
    const draft = JSON.parse(raw) as Draft;
    return draft.subjectType === subjectType && draft.subjectId === subjectId ? draft : null;
  } catch {
    return null;
  }
}

export function ReportControl({
  subjectType,
  subjectId,
  /** What the reporter is looking at, for the form's heading. */
  subjectLabel,
  /** Where sign-in should return to, so a report survives the detour. */
  returnTo,
  variant = 'ghost',
  className,
}: {
  subjectType: ReportSubjectType;
  subjectId: string;
  subjectLabel: string;
  returnTo: string;
  variant?: 'ghost' | 'neutral';
  className?: string;
}) {
  // Guarded push — see `shared/navigation/resilient-router.ts`.
  const router = useResilientRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<Reason>('safeguarding');
  const [details, setDetails] = useState('');

  /*
    Restore after hydration: fields are set during render the first time the
    stored value is seen (no effect, no extra commit, no mismatch), and the
    draft is removed only after a commit that shows it. See the enquiry
    composer, which does the same.
  */
  const rawDraft = useSyncExternalStore(noSubscription, readRawDraft, serverDraft);
  const [considered, setConsidered] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  if (rawDraft !== null && rawDraft !== considered) {
    setConsidered(rawDraft);
    const draft = parseDraft(rawDraft, subjectType, subjectId);
    if (draft) {
      if (REASONS.some((r) => r.value === draft.reason)) setReason(draft.reason);
      setDetails(draft.details ?? '');
      setOpen(true);
      setRestored(true);
    }
  }

  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      // Storage refused: the draft stays and is offered again next time.
    }
  }, [restored]);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const reasonId = useId();
  const detailsId = useId();
  /** Completes the visible "Report" — see `reportButtonName()` in ../schemas. */
  const nameSuffix = ` this ${REPORT_SUBJECT_NOUNS[subjectType]}`;

  const stashAndSignIn = () => {
    try {
      const draft: Draft = { subjectType, subjectId, reason, details };
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Private mode can refuse storage. Losing the draft is bad; blocking the
      // route to sign-in over it would be worse.
    }
    router.push(`/login?next=${encodeURIComponent(returnTo)}`);
  };

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const result = await reportSubject({
        subjectType,
        subjectId,
        reason,
        details: details.trim() || undefined,
        isSafeguarding: reason === 'safeguarding',
      });

      if (!result.ok) {
        /*
          Signed out. The action is the authority on that rather than a session
          read at render time — awaiting the session here would put this control
          behind a Suspense boundary and cost the scholar profile its static
          shell, which is the same trade the enquiry composer makes and for the
          same reason. Reporting needs an account because RLS requires
          `reporter_id = auth.uid()`, and an anonymous report queue is a spam
          queue.
        */
        if (result.error.code === 'UNAUTHENTICATED') {
          stashAndSignIn();
          return;
        }
        setError(result.error.message);
        return;
      }

      // An acknowledgement that stays put, not only a toast. A toast that scrolls
      // away is how someone reports the same thing three times because they
      // cannot tell whether the first one landed.
      setSent(true);
      setOpen(false);
      setDetails('');
      toast.success('Thank you. Our moderation team will look at this.');
    });
  };

  if (sent) {
    return (
      <p className={cn('flex items-center gap-1.5 text-sm text-muted-foreground', className)}>
        <Flag className="size-3.5" aria-hidden="true" />
        Reported — thank you
      </p>
    );
  }

  if (!open) {
    return (
      <Button variant={variant} size="sm" className={className} onClick={() => setOpen(true)}>
        <Flag aria-hidden="true" />
        {/* "Report this enquiry", not "Report": a page can carry several of
            these (the booking page has one for the enquiry and one per
            message), and a name that does not say what it reports is a name a
            screen reader cannot tell apart. The visible word stays short; the
            rest is real text in a `sr-only` span, never an `aria-label` on a
            wrapper (AGENTS.md). Derived from `subjectType`, so no call site has
            to remember it. */}
        Report<span className="sr-only">{nameSuffix}</span>
      </Button>
    );
  }

  return (
    <form
      className={cn(
        'flex w-full flex-col gap-3 rounded-lg border border-border bg-surface-sunken p-4',
        className,
      )}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <p className="text-sm font-medium">Report {subjectLabel}</p>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={reasonId}>What is wrong?</Label>
        <Select
          id={reasonId}
          value={reason}
          onChange={(e) => setReason(e.target.value as Reason)}
          className="h-11 text-sm"
        >
          {REASONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={detailsId}>Anything that would help us act (optional)</Label>
        <Textarea
          id={detailsId}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          maxLength={1000}
          rows={3}
          placeholder="Dates, what was said, and who else was involved."
        />
      </div>

      {/*
        Stated before sending, not after. Someone deciding whether to name a
        safeguarding concern needs two facts: it goes to a restricted queue rather
        than to general moderation, and it is exempt from erasure on request —
        which is also what /safeguarding and the account-deletion screen say.
      */}
      {reason === 'safeguarding' && (
        <p className="flex items-start gap-2 text-sm text-[var(--danger-text)]">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            This goes to a restricted queue only Noor administrators can read, and is kept even if
            you later close your account. If a child is in immediate danger, contact your local
            authorities first.
          </span>
        </p>
      )}

      {error && (
        <p role="alert" className="text-sm text-[var(--danger-text)]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" variant="destructive" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          Send report
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>

      {/* Shown to everyone, because this control no longer knows who is signed in
          — the same trade the enquiry composer makes. */}
      <p className="text-sm text-muted-foreground">
        If you are not signed in yet, what you have written is kept while you do.
      </p>
    </form>
  );
}
