'use client';

import { useId, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { Input, Label, Select } from '@/shared/ui/field';
import {
  acceptBooking,
  cancelBooking,
  completeBooking,
  confirmBooking,
  declineBooking,
  markNoShow,
} from '../actions';
import { DECLINE_REASONS } from '../schemas';
import type { BookingStatus } from '../schemas';

/**
 * Only the transitions that are legal from the current state are offered.
 *
 * The database decides legality regardless (migration 0004), so this is UX, not
 * enforcement — but offering an action that will be refused is its own kind of
 * lie.
 */
export function BookingActions({
  bookingId,
  status,
  viewerIsScholar,
  suggestedAmount,
  currencyPeriod,
  startsOn,
}: {
  bookingId: string;
  status: BookingStatus;
  viewerIsScholar: boolean;
  suggestedAmount: number | null;
  currencyPeriod: string;
  /** The date already on the booking (`YYYY-MM-DD`), offered pre-filled when confirming. */
  startsOn: string | null;
}) {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [panel, setPanel] = useState<'none' | 'decline' | 'confirm' | 'cancel'>('none');

  /*
    `status` is the settled signal: every transition this panel offers changes it,
    so when the server-rendered prop moves the refresh has landed. If it has not
    landed within the deadline the page reloads itself.

    This replaces a `useTransition` whose `isPending` covered the mutation *and*
    the subsequent `router.refresh()`. That is how PRD TS-1 came to fail in
    production: `acceptBooking` succeeded, the database stamped
    `contact_unlocked_at`, the refreshed payload arrived in the browser — and
    because the router never committed it, `isPending` stayed true, Accept and
    Decline stayed disabled for ever, and the scholar went on reading "Awaiting
    reply" with no error anywhere. See `shared/navigation/resilient-router.ts`.
  */
  const { pending: refreshing, refresh } = useResilientRefresh(status);
  const pending = submitting || refreshing;

  const [reason, setReason] = useState<(typeof DECLINE_REASONS)[number]['value']>('unavailable');
  const [note, setNote] = useState('');
  const [amount, setAmount] = useState(suggestedAmount?.toString() ?? '');
  const [period, setPeriod] = useState(currencyPeriod || 'month');
  const [cancelReason, setCancelReason] = useState('');
  const [agreedStart, setAgreedStart] = useState(startsOn ?? '');

  // `useId`, not literal ids: two of these panels can never share a page today,
  // but a literal `id="reason"` is one refactor away from a duplicate.
  const ids = {
    reason: useId(),
    note: useId(),
    amount: useId(),
    period: useId(),
    start: useId(),
    cancel: useId(),
  };

  const run = async (fn: () => Promise<{ ok: boolean; error?: { message: string } }>) => {
    setError(null);
    setSubmitting(true);
    try {
      const result = (await fn()) as { ok: boolean; error?: { message: string } };
      if (!result.ok) {
        setError(result.error?.message ?? 'That did not work.');
        return;
      }
      setPanel('none');
      refresh();
    } catch {
      // A rejected action used to be an unhandled rejection inside a transition:
      // no message, and the buttons re-enabled as if nothing had happened. A
      // dropped connection mid-accept has to say so.
      setError('We could not reach the server. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const busy = pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null;

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <p role="alert" className="text-base text-[var(--danger-text)]">
          {error}
        </p>
      )}

      {/* ── Scholar decides on a pending enquiry ─────────────────────────── */}
      {status === 'pending' && viewerIsScholar && panel === 'none' && (
        <div className="flex flex-wrap gap-3">
          <Button disabled={pending} onClick={() => void run(() => acceptBooking({ bookingId }))}>
            {busy ?? <Check aria-hidden="true" />}
            Accept and reply
          </Button>
          <Button variant="neutral" disabled={pending} onClick={() => setPanel('decline')}>
            <X aria-hidden="true" />
            Decline
          </Button>
        </div>
      )}

      {status === 'pending' && !viewerIsScholar && (
        <p className="text-base text-muted-foreground">
          Waiting for a reply. You will be notified as soon as they respond.
        </p>
      )}

      {panel === 'decline' && (
        <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
          <Label className="text-lg" htmlFor={ids.reason}>
            Why are you declining?
          </Label>
          <Select
            id={ids.reason}
            value={reason}
            onChange={(e) => setReason(e.target.value as typeof reason)}
            className="h-11 h-14 text-base"
          >
            {DECLINE_REASONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>
          {/* A real label: a placeholder disappears on the first keystroke and is
              not an accessible name. */}
          <Label className="text-lg" htmlFor={ids.note}>
            Anything you want to add (optional)
          </Label>
          <Input
            id={ids.note}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="h-11 h-14 text-base"
          />
          <p className="text-base text-muted-foreground">
            The reason helps us suggest better alternatives to them. It is not shown as a criticism.
          </p>
          <div className="flex gap-2">
            <Button
              variant="neutral"
              disabled={pending}
              onClick={() =>
                void run(() => declineBooking({ bookingId, reason, note: note || undefined }))
              }
            >
              {busy}
              Confirm decline
            </Button>
            <Button variant="ghost" onClick={() => setPanel('none')}>
              Back
            </Button>
          </div>
        </div>
      )}

      {/* ── Agreeing terms ───────────────────────────────────────────────── */}
      {status === 'accepted' && panel === 'none' && (
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => setPanel('confirm')}>Confirm terms</Button>
          <Button variant="ghost" onClick={() => setPanel('cancel')}>
            Cancel
          </Button>
        </div>
      )}

      {panel === 'confirm' && (
        <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
          <p className="text-base font-medium">What did you agree?</p>
          <p className="text-base leading-relaxed text-muted-foreground">
            Noor records this so you both have the same written record. We do not hold or process
            the money.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label className="text-lg" htmlFor={ids.amount}>
                Agreed amount (₹)
              </Label>
              <Input
                id={ids.amount}
                type="number"
                min={0}
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="h-11 h-14 text-base"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label className="text-lg" htmlFor={ids.period}>
                Period
              </Label>
              <Select
                id={ids.period}
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="h-11 h-14 text-base"
              >
                <option value="hour">per hour</option>
                <option value="session">per session</option>
                <option value="day">per day</option>
                <option value="month">per month</option>
                <option value="event">per event</option>
              </Select>
            </div>
            {/* Pre-filled with the date already on the booking, and sent only if
                it was changed — confirming terms must never erase a date. */}
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label className="text-lg" htmlFor={ids.start}>
                Start date
              </Label>
              <Input
                id={ids.start}
                type="date"
                value={agreedStart}
                onChange={(e) => setAgreedStart(e.target.value)}
                className="h-11 h-14 text-base"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              disabled={pending || !amount}
              onClick={() =>
                void run(() =>
                  confirmBooking({
                    bookingId,
                    agreedAmount: Number(amount),
                    ratePeriod: period as 'hour' | 'session' | 'day' | 'month' | 'event',
                    // Only a change is sent; omitted means "keep the booking's date".
                    ...(agreedStart && agreedStart !== startsOn ? { startsOn: agreedStart } : {}),
                  }),
                )
              }
            >
              {busy}
              Confirm
            </Button>
            <Button variant="ghost" onClick={() => setPanel('none')}>
              Back
            </Button>
          </div>
        </div>
      )}

      {/* ── Wrapping up ──────────────────────────────────────────────────── */}
      {(status === 'confirmed' || status === 'in_progress') && panel === 'none' && (
        <div className="flex flex-wrap gap-3">
          <Button disabled={pending} onClick={() => void run(() => completeBooking({ bookingId }))}>
            {busy ?? <Check aria-hidden="true" />}
            Mark complete
          </Button>
          <Button
            variant="neutral"
            disabled={pending}
            onClick={() => void run(() => markNoShow({ bookingId }))}
          >
            They did not attend
          </Button>
          <Button variant="ghost" onClick={() => setPanel('cancel')}>
            Cancel
          </Button>
        </div>
      )}

      {panel === 'cancel' && (
        <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
          <Label className="text-lg" htmlFor={ids.cancel}>
            Why are you cancelling?
          </Label>
          <Input
            id={ids.cancel}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="A short reason"
            className="h-11 h-14 text-base"
          />
          <div className="flex gap-2">
            <Button
              variant="destructive"
              disabled={pending || cancelReason.trim().length < 3}
              onClick={() => void run(() => cancelBooking({ bookingId, reason: cancelReason }))}
            >
              {busy}
              Cancel this booking
            </Button>
            <Button variant="ghost" onClick={() => setPanel('none')}>
              Back
            </Button>
          </div>
        </div>
      )}

      {['completed', 'declined', 'cancelled', 'no_show', 'expired'].includes(status) && (
        <p className="text-base text-muted-foreground">
          This enquiry is closed. Nothing further to do here.
        </p>
      )}
    </div>
  );
}
