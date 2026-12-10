'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  AlertTriangle,
  Check,
  Circle,
  ExternalLink,
  FileText,
  HelpCircle,
  Loader2,
  X,
} from 'lucide-react';

import { cn } from '@/lib/utils/cn';
import { useResilientRouter } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { Label, Select, Textarea } from '@/shared/ui/field';
import { decideVerification, getDocumentUrl } from '../actions';
import { REASON_CODES } from '../reason-codes';

/**
 * Opens a document in a new tab via a 60-second signed URL.
 *
 * Fetched on click rather than rendered into the page: a signed URL sitting in
 * the HTML would be in the browser cache, the RSC payload, and any logging
 * that captures markup, long after the minute is up.
 */
export function DocumentLink({
  documentId,
  label,
  meta,
}: {
  documentId: string;
  label: string;
  meta: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <li>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const result = await getDocumentUrl({ documentId });
            if (!result.ok) {
              setError(result.error.message);
              return;
            }
            window.open(result.data.url, '_blank', 'noopener,noreferrer');
          })
        }
        className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-border bg-surface p-4 text-start transition-colors hover:border-primary/40 hover:bg-surface-sunken"
      >
        {pending ? (
          <Loader2
            className="size-5 shrink-0 animate-spin text-muted-foreground"
            aria-hidden="true"
          />
        ) : (
          <FileText className="size-5 shrink-0 text-primary" aria-hidden="true" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold capitalize">{label}</span>
          <span className="block truncate text-sm text-muted-foreground">{meta}</span>
        </span>
        <ExternalLink className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
      {error && <p className="mt-1 text-sm text-[var(--danger-text)]">{error}</p>}
    </li>
  );
}

const CHECKS: ReadonlyArray<{ title: string; hint: string }> = [
  {
    title: 'The name on the document matches the profile',
    hint: 'Compare the name on the certificate with the applicant’s name.',
  },
  {
    title: 'The institution is plausible and, where possible, confirmed',
    hint: 'Look it up in the registry, or confirm with the institution.',
  },
  {
    title: 'The dates are consistent with the stated experience',
    hint: 'Years of study should fit the titles and experience they claim.',
  },
  {
    title: 'The document is legible and unaltered',
    hint: 'Every line is readable and nothing looks edited.',
  },
];

/**
 * The decision surface.
 *
 * A checklist that must be worked through before Approve unlocks. Not
 * bureaucracy: a reviewer clearing a queue under time pressure will approve on
 * a glance, and this is the thing standing between that and a forged
 * certificate reaching a family's home.
 *
 * Suspected forgery deliberately does not ban anyone. It flags for a second
 * admin — one reviewer should not be able to end someone's livelihood on one
 * look (docs/03 UF-4).
 */
export function DecisionPanel({
  requestId,
  scholarName,
}: {
  requestId: string;
  scholarName: string;
}) {
  const router = useRouter();
  // Push and replace go through the guarded navigator: a programmatic
  // navigation on Next 16.2.12 sometimes never commits, which would leave the
  // reader on the form they just submitted with no sign anything happened.
  // See `shared/navigation/resilient-router.ts`.
  const nav = useResilientRouter();
  const [checked, setChecked] = useState<boolean[]>(CHECKS.map(() => false));
  const [needsInfo, setNeedsInfo] = useState<boolean[]>(CHECKS.map(() => false));
  const [mode, setMode] = useState<'none' | 'reject' | 'info'>('none');
  const [reasonCode, setReasonCode] = useState<(typeof REASON_CODES)[number]['value']>('illegible');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const allChecked = checked.every(Boolean);
  const infoItems = CHECKS.filter((_, i) => needsInfo[i]).map((c) => c.title);

  const toggleChecked = (i: number) => {
    setChecked((prev) => prev.map((v, x) => (x === i ? !v : v)));
    setNeedsInfo((prev) => prev.map((v, x) => (x === i ? false : v)));
  };
  const toggleNeedsInfo = (i: number) => {
    setNeedsInfo((prev) => prev.map((v, x) => (x === i ? !v : v)));
    setChecked((prev) => prev.map((v, x) => (x === i ? false : v)));
  };
  // "Request changes" starts from the items marked as needing information, so
  // the reviewer's per-item judgement is not retyped. Editable before sending.
  const openRequestChanges = () => {
    if (!reason && infoItems.length > 0) {
      setReason(`Please help us with:\n${infoItems.map((t) => `- ${t}`).join('\n')}`);
    }
    setMode('info');
  };

  const decide = (decision: 'approve' | 'reject' | 'request_info') =>
    startTransition(async () => {
      setError(null);
      const result = await decideVerification({
        requestId,
        decision,
        reason: reason || undefined,
        reasonCode: decision === 'reject' ? reasonCode : undefined,
        notes: notes || undefined,
      });
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      nav.push('/admin/verification');
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="type-h3">Before you decide</h2>
        <p className="mt-1 text-base text-muted-foreground">
          Tick each check against the documents. Approve unlocks when all are done.
        </p>
        <ul className="mt-3 flex flex-col">
          {CHECKS.map((check, i) => {
            const state = checked[i] ? 'checked' : needsInfo[i] ? 'info' : 'open';
            const id = `check-${i}`;
            return (
              <li
                key={check.title}
                className="flex flex-wrap items-start gap-x-4 gap-y-3 border-t border-border py-4"
              >
                <label
                  htmlFor={id}
                  className="flex min-h-12 min-w-0 flex-1 basis-64 cursor-pointer items-start gap-4"
                >
                  <input
                    id={id}
                    type="checkbox"
                    checked={checked[i]}
                    onChange={() => toggleChecked(i)}
                    className="mt-0.5 size-7 shrink-0 cursor-pointer accent-[var(--primary)]"
                  />
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="text-lg leading-snug font-semibold">{check.title}</span>
                    <span className="text-base text-muted-foreground">{check.hint}</span>
                    <span
                      className={cn(
                        'flex items-center gap-1.5 text-base font-medium',
                        state === 'checked' && 'text-[var(--success-text)]',
                        state === 'info' && 'text-accent-text',
                        state === 'open' && 'text-muted-foreground',
                      )}
                    >
                      {state === 'checked' && <Check className="size-4" aria-hidden="true" />}
                      {state === 'info' && <HelpCircle className="size-4" aria-hidden="true" />}
                      {state === 'open' && <Circle className="size-4" aria-hidden="true" />}
                      {state === 'checked'
                        ? 'Checked'
                        : state === 'info'
                          ? 'Needs more information'
                          : 'Not checked yet'}
                    </span>
                  </span>
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant={needsInfo[i] ? 'secondary' : 'neutral'}
                  aria-pressed={needsInfo[i]}
                  onClick={() => toggleNeedsInfo(i)}
                >
                  <HelpCircle aria-hidden="true" />
                  Needs info
                  <span className="sr-only">: {check.title}</span>
                </Button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="notes">Reviewer notes</Label>
        <Textarea
          id="notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="Anything the next reviewer should know."
        />
        <p className="text-sm text-muted-foreground">Staff-only. Never shown to {scholarName}.</p>
      </div>

      {error && (
        <p role="alert" className="text-base text-[var(--danger-text)]">
          {error}
        </p>
      )}

      {mode === 'none' && (
        <div className="flex flex-col gap-3 border-t border-border pt-5">
          <div className="flex flex-wrap gap-3">
            <Button disabled={pending || !allChecked} onClick={() => decide('approve')}>
              {pending ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <Check aria-hidden="true" />
              )}
              Approve verification
            </Button>
            <Button variant="outline" disabled={pending} onClick={openRequestChanges}>
              <HelpCircle aria-hidden="true" />
              Request changes
            </Button>
            <Button variant="destructive" disabled={pending} onClick={() => setMode('reject')}>
              <X aria-hidden="true" />
              Reject
            </Button>
          </div>
          {!allChecked && (
            <p className="text-base text-muted-foreground">
              Work through the checks above to enable Approve.
            </p>
          )}
        </div>
      )}

      {mode === 'reject' && (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface-sunken p-5">
          <Label htmlFor="reasonCode">Why is this rejected?</Label>
          <Select
            id="reasonCode"
            value={reasonCode}
            onChange={(e) => setReasonCode(e.target.value as typeof reasonCode)}
          >
            {REASON_CODES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>

          {reasonCode === 'suspected_forgery' && (
            <p className="flex items-start gap-2 rounded-lg bg-[var(--color-warning)]/12 p-3 text-base leading-relaxed">
              <AlertTriangle className="mt-1 size-4 shrink-0 text-accent-text" aria-hidden="true" />
              This flags the account for a second admin rather than banning it. One reviewer should
              not end someone’s livelihood on a single look.
            </p>
          )}

          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder="What should they fix? This is sent to them."
            aria-label="Message to the applicant"
          />
          <div className="flex flex-wrap gap-3">
            <Button variant="destructive" disabled={pending} onClick={() => decide('reject')}>
              {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
              Confirm rejection
            </Button>
            <Button variant="ghost" onClick={() => setMode('none')}>
              Back
            </Button>
          </div>
        </div>
      )}

      {mode === 'info' && (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface-sunken p-5">
          <Label htmlFor="askReason">What do you need from them?</Label>
          <Textarea
            id="askReason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={4}
            placeholder="e.g. a clearer photo of the second page"
          />
          <p className="text-sm text-muted-foreground">
            This keeps their place in the queue rather than sending them to the back.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button disabled={pending} onClick={() => decide('request_info')}>
              {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
              Send request
            </Button>
            <Button variant="ghost" onClick={() => setMode('none')}>
              Back
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
