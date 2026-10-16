'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { AlertTriangle, Check, ExternalLink, FileText, HelpCircle, Loader2, X } from 'lucide-react';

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
        className="flex w-full items-center gap-3 rounded-lg border border-border p-3 text-start transition-colors hover:border-primary/40"
      >
        {pending ? (
          <Loader2
            className="size-4 shrink-0 animate-spin text-muted-foreground"
            aria-hidden="true"
          />
        ) : (
          <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{label}</span>
          <span className="block truncate text-xs text-muted-foreground">{meta}</span>
        </span>
        <ExternalLink className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
      {error && <p className="mt-1 text-xs text-[var(--danger-text)]">{error}</p>}
    </li>
  );
}

const CHECKS = [
  'The name on the document matches the profile',
  'The institution is plausible and, where possible, confirmed',
  'The dates are consistent with the stated experience',
  'The document is legible and unaltered',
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
  const [mode, setMode] = useState<'none' | 'reject' | 'info'>('none');
  const [reasonCode, setReasonCode] = useState<(typeof REASON_CODES)[number]['value']>('illegible');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const allChecked = checked.every(Boolean);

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
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="mb-3 type-h3">Before you decide</h2>
        <ul className="flex flex-col gap-2">
          {CHECKS.map((check, i) => (
            <li key={check}>
              <label className="flex cursor-pointer items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={checked[i]}
                  onChange={() => setChecked((prev) => prev.map((v, x) => (x === i ? !v : v)))}
                  className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
                />
                <span className="text-subtle-foreground">{check}</span>
              </label>
            </li>
          ))}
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
          className="text-sm"
        />
        <p className="text-xs text-muted-foreground">Staff-only. Never shown to {scholarName}.</p>
      </div>

      {error && (
        <p role="alert" className="text-sm text-[var(--danger-text)]">
          {error}
        </p>
      )}

      {mode === 'none' && (
        <div className="flex flex-wrap gap-3">
          <Button disabled={pending || !allChecked} onClick={() => decide('approve')}>
            {pending ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Check aria-hidden="true" />
            )}
            Approve
          </Button>
          <Button variant="outline" disabled={pending} onClick={() => setMode('info')}>
            <HelpCircle aria-hidden="true" />
            Ask for more
          </Button>
          <Button variant="destructive" disabled={pending} onClick={() => setMode('reject')}>
            <X aria-hidden="true" />
            Reject
          </Button>
        </div>
      )}

      {!allChecked && mode === 'none' && (
        <p className="text-xs text-muted-foreground">
          Work through the checks above to enable Approve.
        </p>
      )}

      {mode === 'reject' && (
        <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
          <Label htmlFor="reasonCode">Why is this rejected?</Label>
          <Select
            id="reasonCode"
            value={reasonCode}
            onChange={(e) => setReasonCode(e.target.value as typeof reasonCode)}
            className="h-11 text-sm"
          >
            {REASON_CODES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>

          {reasonCode === 'suspected_forgery' && (
            <p className="flex items-start gap-2 rounded-lg bg-[var(--color-warning)]/12 p-3 text-xs leading-relaxed">
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0 text-accent-text"
                aria-hidden="true"
              />
              This flags the account for a second admin rather than banning it. One reviewer should
              not end someone’s livelihood on a single look.
            </p>
          )}

          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder="What should they fix? This is sent to them."
            className="text-sm"
          />
          <div className="flex gap-2">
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
        <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
          <Label htmlFor="askReason">What do you need from them?</Label>
          <Textarea
            id="askReason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder="e.g. a clearer photo of the second page"
            className="text-sm"
          />
          <p className="text-xs text-muted-foreground">
            This keeps their place in the queue rather than sending them to the back.
          </p>
          <div className="flex gap-2">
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
