'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, useTransition, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Mail,
  MailCheck,
  MessageSquareText,
  Smartphone,
} from 'lucide-react';

import { requestEmailOtp, signInWithGoogle, verifyEmailOtp } from '../actions';
import { useResilientRouter } from '@/shared/navigation/resilient-router';
import { Turnstile } from '@/shared/forms/turnstile';
import { OtpInput } from './otp-input';
import { Button } from '@/shared/ui/button';
import { CardIcon } from '@/shared/ui/card';
import { FieldError, FieldGroup, FieldHint, Input, Label } from '@/shared/ui/field';
import { Enter } from '@/shared/motion/enter';
import { optionalNext } from '@/lib/auth/redirect';

const RESEND_SECONDS = 45;

/**
 * How the destination is named back to the user on the code screen.
 *
 * Phone numbers are stored and sent as bare digits, which is unreadable — a
 * leading `+` is the difference between "919820011223" and a number someone
 * recognises as their own.
 */
function formatSentTo(channel: 'email' | 'phone', value: string): string {
  return channel === 'phone' ? `+${value}` : value;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4.5" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.4a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.6-5.2 3.6-8.8Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 6-1.1 8-3l-3.9-3a7.2 7.2 0 0 1-10.7-3.8h-4v3.1A12 12 0 0 0 12 24Z"
      />
      <path fill="#FBBC05" d="M5.4 14.2a7.2 7.2 0 0 1 0-4.6V6.5h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path
        fill="#EA4335"
        d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.5l4 3.1A7.2 7.2 0 0 1 12 4.8Z"
      />
    </svg>
  );
}

/**
 * Two-stage sign-in: email → code.
 *
 * Kept in one component because the email must survive into the verify step. A
 * user who has to retype their address after switching to their mail app is a
 * user who gives up.
 */
/**
 * Messages for the failure modes `/auth/callback` can redirect back with.
 *
 * A closed map, not the raw query value: rendering an arbitrary `?error=` string
 * would let anyone put text of their choosing on our sign-in page.
 */
const CALLBACK_ERRORS: Record<string, string> = {
  oauth: 'Google sign-in was cancelled or refused. Please try again.',
  missing_code: 'That sign-in link was incomplete. Please try again.',
  exchange: 'We could not complete that sign-in. Please try again.',
};

export function LoginForm() {
  /*
   * `next` and `error` are read here rather than awaited in a server component
   * so that `/login` keeps its static shell: awaiting `searchParams` on the
   * server makes the route dynamic under `cacheComponents`, and there is nothing
   * on this page worth paying that for.
   *
   * (An earlier version of this comment called it a workaround for a framework
   * hydration defect. There was no such defect — ADR-003 is withdrawn; the
   * symptom was a measurement artefact from a browser tab that was never
   * painted. The client-side read stands on the static-shell argument alone.)
   *
   * `optionalNext` is pure and unit-tested, so the open-redirect guard moves
   * across unchanged — and `requestEmailOtp` re-sanitises regardless, which is
   * where that guarantee actually lives.
   */
  const searchParams = useSearchParams();
  const next = optionalNext(searchParams.get('next') ?? undefined);
  const callbackError = CALLBACK_ERRORS[searchParams.get('error') ?? ''];

  /*
   * Which door they came through at `/join`, carried across the sign-in detour.
   *
   * It is *intent*, not authorisation: it pre-selects a card on the role chooser
   * and nothing else. `selectRole` still writes the grant, and its schema admits
   * only 'seeker' and 'scholar', so a hand-edited `?role=admin` reaches nothing.
   * Anything other than the two known values is dropped rather than passed on.
   */
  const rawRole = searchParams.get('role');
  const roleIntent = rawRole === 'scholar' || rawRole === 'seeker' ? rawRole : null;

  /**
   * Re-attach the intent when — and only when — the destination is the role
   * chooser. Appending it to `/dashboard` or to a `next` the user asked for
   * would put a meaningless query string in the address bar of every returning
   * sign-in.
   */
  const withRoleIntent = (destination: string) =>
    roleIntent && destination === '/onboarding/role'
      ? `${destination}?role=${roleIntent}`
      : destination;

  const router = useRouter();
  // Push and replace go through the guarded navigator: a programmatic
  // navigation on Next 16.2.12 sometimes never commits, which would leave the
  // reader on the form they just submitted with no sign anything happened.
  // See `shared/navigation/resilient-router.ts`.
  const nav = useResilientRouter();
  const [stage, setStage] = useState<'identifier' | 'code'>('identifier');
  const [channel, setChannel] = useState<'email' | 'phone'>('email');
  // The identifier the code was actually sent to, kept so the verify step and
  // the "resend" both address the same destination the user saw confirmed.
  const [sentTo, setSentTo] = useState('');
  // `undefined` means Turnstile is not configured at all, so the form should not
  // wait for a token that will never arrive. `null` means it is configured and
  // the challenge is unsolved or has expired.
  const turnstileConfigured = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  // The server's message for the email or phone field, shown *on* that field.
  // It used to be dropped: the form said "Please check the highlighted fields."
  // and highlighted nothing.
  const [identifierError, setIdentifierError] = useState<string | null>(null);
  // What was typed, per channel, kept across the trip to the code screen and
  // back: "Use a different email" is usually "I mistyped one letter", and an
  // empty field makes them retype the whole address.
  const [typed, setTyped] = useState<{ email: string; phone: string }>({ email: '', phone: '' });
  // Bumped when a code is refused, so the cells empty instead of keeping the
  // wrong digits — otherwise the first digit of the retry completes the set and
  // re-submits the old code.
  const [codeAttempt, setCodeAttempt] = useState(0);
  const [cooldown, setCooldown] = useState(0);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  /**
   * Issue a fresh Turnstile challenge. A token is single-use **whether or not
   * the request succeeded** — Cloudflare's siteverify consumes it either way —
   * so any send, good or bad, has spent it.
   */
  const renewChallenge = () => {
    setTurnstileToken(null);
    setTurnstileReset((n) => n + 1);
  };

  const sendCode = (identifier: string) => {
    setError(null);
    setFieldError(null);
    setIdentifierError(null);
    startTransition(async () => {
      const result = await requestEmailOtp({
        ...(channel === 'phone'
          ? { channel: 'phone' as const, phone: identifier }
          : { channel: 'email' as const, email: identifier }),
        next,
        turnstileToken: turnstileToken ?? undefined,
      });
      if (!result.ok) {
        // A retry must not replay the token this attempt already spent; that
        // turned every second try into a guaranteed BOT_CHECK failure.
        if (turnstileConfigured) renewChallenge();
        const fields = result.error.fields ?? {};
        const onIdentifier = fields[channel]?.[0];
        if (onIdentifier && stage === 'identifier') {
          // On the field, with aria-invalid and aria-describedby. Not repeated
          // in the form alert: FieldError is itself role="alert", and two
          // announcements of one problem is noise.
          setIdentifierError(onIdentifier);
          return;
        }
        // Any other field (an over-long `next`, say) has nothing on screen to
        // highlight, so name the problem rather than pointing at nothing.
        const other = Object.values(fields).flat()[0];
        setError(onIdentifier ?? other ?? result.error.message);
        return;
      }
      // Read back what the server normalised rather than echoing the raw input:
      // a pasted "+91 98200 11223" is stored as digits, and the code screen has
      // to name the same thing the verify call will send.
      setSentTo(result.data.sentTo);
      setStage('code');
      setCooldown(RESEND_SECONDS);
      // The token has now been spent. The code screen mounts its own widget for
      // the resend (see below), so clearing it here is what makes "Send a new
      // code" wait for a fresh solve instead of replaying a consumed token.
      renewChallenge();
    });
  };

  const submitCode = (code: string) => {
    setError(null);
    setFieldError(null);
    startTransition(async () => {
      const result = await verifyEmailOtp({
        ...(channel === 'phone'
          ? { channel: 'phone' as const, phone: sentTo }
          : { channel: 'email' as const, email: sentTo }),
        token: code,
        next,
      });
      if (!result.ok) {
        setFieldError(result.error.fields?.token?.[0] ?? result.error.message);
        setError(result.error.message);
        setCodeAttempt((n) => n + 1);
        return;
      }
      // Navigate first, refresh second — the order matters and the other way
      // round is a bug.
      //
      // `router.refresh()` re-fetches the route you are *currently on*, which
      // here is `/login`, now carrying a valid session cookie. `proxy.ts` lists
      // `/login` in `AUTH_ONLY_PREFIXES` and bounces signed-in users to `/`, so
      // that refresh raced the `replace` and won: every user landed on the home
      // page regardless of role, and `resolveDestination`'s work — admin to
      // `/admin`, scholar to `/dashboard`, a new user to the role chooser — was
      // silently discarded. The redirect looked deliberate, which is why it
      // survived so long.
      //
      // `replace` fetches the destination server-side with the new cookies
      // already set, so there is no signed-out flash to guard against; the
      // refresh afterwards is belt and braces for any cached segment above it.
      nav.replace(withRoleIntent(result.data.redirectTo));
      router.refresh();
    });
  };

  if (stage === 'code') {
    return (
      <div className="flex flex-col gap-7">
        <div className="flex flex-col gap-3">
          <Enter step={2}>
            <CardIcon className="size-14 rounded-xl [&_svg]:size-6">
              <MailCheck />
            </CardIcon>
          </Enter>
          <Enter step={3}>
            <h1 className="type-h1">Enter your code</h1>
          </Enter>
          <Enter step={4}>
            <p className="text-base leading-relaxed text-pretty text-subtle-foreground">
              We sent a 6-digit code to{' '}
              <span className="font-medium break-all text-foreground">
                {formatSentTo(channel, sentTo)}
              </span>
              . It expires in 10 minutes.
            </p>
          </Enter>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const code = new FormData(e.currentTarget).get('token');
            if (typeof code === 'string' && code.length === 6) submitCode(code);
          }}
          className="flex flex-col gap-5"
        >
          <OtpInput
            onComplete={submitCode}
            disabled={pending}
            error={Boolean(fieldError)}
            clearSignal={codeAttempt}
          />

          {error && <FormAlert>{error}</FormAlert>}

          <Button type="submit" size="lg" disabled={pending} className="w-full">
            {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
            {pending ? 'Checking…' : 'Continue'}
          </Button>
        </form>

        <div className="flex flex-col items-center gap-3 border-t border-border pt-5 text-sm">
          <p className="text-center text-muted-foreground">
            Didn’t arrive? Check your spam folder first.
          </p>
          {/*
            The resend is a public write like the first send, so it needs a
            bot check of its own. The identifier step's widget unmounts with that
            step, and the token it produced was spent on the first send — so the
            resend used to go out with no token at all and fail BOT_CHECK every
            time. Mounted only once the countdown ends: a token expires after
            five minutes, and solving one the instant the screen appears would
            hand someone who waits a stale token. Height reserved so the buttons
            below do not jump when Cloudflare's iframe arrives.
          */}
          {turnstileConfigured && (
            <div className="flex min-h-[65px] justify-center">
              {cooldown <= 0 && (
                <Turnstile onToken={setTurnstileToken} resetSignal={turnstileReset} />
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => sendCode(sentTo)}
            disabled={cooldown > 0 || pending || (turnstileConfigured && !turnstileToken)}
            className="rounded-sm font-medium text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:font-normal disabled:text-muted-foreground disabled:no-underline"
            data-tabular
          >
            {cooldown > 0
              ? `Resend code in ${cooldown}s`
              : turnstileConfigured && !turnstileToken
                ? 'Checking you’re not a robot…'
                : 'Send a new code'}
          </button>
          <button
            type="button"
            onClick={() => {
              setStage('identifier');
              setError(null);
              setFieldError(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
          >
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            {channel === 'phone' ? 'Use a different number' : 'Use a different email'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2.5">
        <Enter step={2}>
          <span className="type-arabic text-2xl text-accent-text" lang="ar" dir="rtl">
            السلام عليكم
          </span>
        </Enter>
        <Enter step={3}>
          <h1 className="type-h1">Sign in to Noor</h1>
        </Enter>
        <Enter step={4}>
          <p className="text-base leading-relaxed text-pretty text-subtle-foreground">
            No password. We send you a code each time — and if you are new, the same code creates
            your account.
          </p>
        </Enter>
      </div>

      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await signInWithGoogle({ next });
            if (!result.ok) {
              setError(result.error.message);
              return;
            }
            window.location.href = result.data.url;
          })
        }
      >
        <GoogleMark />
        Continue with Google
      </Button>

      <div className="flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-gradient-to-r from-transparent to-border rtl:bg-gradient-to-l" />
        <span className="type-overline text-muted-foreground">or with a code</span>
        <span className="h-px flex-1 bg-gradient-to-l from-transparent to-border rtl:bg-gradient-to-r" />
      </div>

      {/* Redirected back from /auth/callback with a failure. Above the form,
          where the page used to render it before the workaround. */}
      {callbackError && <FormAlert>{callbackError}</FormAlert>}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const value = new FormData(e.currentTarget).get(channel);
          if (typeof value === 'string' && value.trim()) sendCode(value);
        }}
        className="flex flex-col gap-5"
      >
        {/* Two real radios in a fieldset, not styled buttons.
            A segmented control built from <button>s announces as two unrelated
            buttons and cannot be operated with arrow keys; radios get the group
            name, the current selection and keyboard behaviour for free. The
            labels are visually the control — `sr-only` inputs with `peer-*`
            styling — so nothing is lost by doing it properly. */}
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">How would you like to receive your code?</legend>
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-surface-sunken p-1">
            {(
              [
                { value: 'email', label: 'Email', icon: Mail },
                { value: 'phone', label: 'Phone', icon: Smartphone },
              ] as const
            ).map((option) => (
              <div key={option.value}>
                <input
                  type="radio"
                  name="channel"
                  id={`channel-${option.value}`}
                  value={option.value}
                  checked={channel === option.value}
                  onChange={() => {
                    setChannel(option.value);
                    // Switching channel invalidates any error about what was
                    // typed — carrying "enter a valid email" over to a phone
                    // field is worse than saying nothing. The typed values
                    // themselves are kept per channel, so switching back loses
                    // nothing.
                    setError(null);
                    setFieldError(null);
                    setIdentifierError(null);
                  }}
                  disabled={pending}
                  className="peer sr-only"
                />
                <label
                  htmlFor={`channel-${option.value}`}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-[color,background-color,box-shadow] duration-200 peer-checked:bg-surface peer-checked:text-foreground peer-checked:shadow-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus-ring)] hover:text-foreground"
                >
                  <option.icon className="size-4" aria-hidden="true" />
                  {option.label}
                </label>
              </div>
            ))}
          </div>
        </fieldset>

        {channel === 'email' ? (
          <FieldGroup>
            <Label htmlFor="email">Email address</Label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute start-4 top-1/2 size-4.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
                disabled={pending}
                value={typed.email}
                onChange={(e) => {
                  const email = e.target.value;
                  setTyped((t) => ({ ...t, email }));
                  setIdentifierError(null);
                }}
                aria-invalid={identifierError ? true : undefined}
                aria-describedby={identifierError ? 'email-error' : undefined}
                className="ps-11"
              />
            </div>
            {identifierError && <FieldError id="email-error">{identifierError}</FieldError>}
          </FieldGroup>
        ) : (
          <FieldGroup>
            <Label htmlFor="phone">Phone number</Label>
            <div className="relative">
              <Smartphone
                className="pointer-events-none absolute start-4 top-1/2 size-4.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="phone"
                name="phone"
                // `tel`, not `number`: a number input strips the leading `+`,
                // rejects spaces people naturally type, and offers a spinner for a
                // value that is not a quantity.
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                placeholder="+91 98200 11223"
                disabled={pending}
                value={typed.phone}
                onChange={(e) => {
                  const phone = e.target.value;
                  setTyped((t) => ({ ...t, phone }));
                  setIdentifierError(null);
                }}
                aria-invalid={identifierError ? true : undefined}
                aria-describedby={identifierError ? 'phone-error phone-hint' : 'phone-hint'}
                className="ps-11"
              />
            </div>
            {identifierError && <FieldError id="phone-error">{identifierError}</FieldError>}
            <FieldHint id="phone-hint">
              Include your country code. We will text you a 6-digit code.
            </FieldHint>
          </FieldGroup>
        )}

        {/* Centred, and given its height up front so the button below does not
            jump when Cloudflare's iframe arrives. Renders nothing (and so
            reserves nothing) when Turnstile is not configured. */}
        {turnstileConfigured && (
          <div className="flex min-h-[65px] justify-center">
            <Turnstile onToken={setTurnstileToken} resetSignal={turnstileReset} />
          </div>
        )}

        {error && <FormAlert>{error}</FormAlert>}

        {/*
          Disabled until the challenge is solved, but only when there is a
          challenge to solve. Without the `turnstileConfigured` guard a local
          clone with no Cloudflare account would have a permanently dead button.
        */}
        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={pending || (turnstileConfigured && !turnstileToken)}
        >
          {pending ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : channel === 'phone' ? (
            <MessageSquareText aria-hidden="true" />
          ) : (
            <Mail aria-hidden="true" />
          )}
          {/* Names the channel it will actually use. "Email me a code" beside a
              phone field is the kind of small lie that makes people distrust the
              whole form. */}
          {pending ? 'Sending…' : channel === 'phone' ? 'Text me a code' : 'Email me a code'}
        </Button>
      </form>

      <p className="text-sm leading-relaxed text-muted-foreground">
        By continuing you agree to our{' '}
        <Link
          href="/terms"
          className="rounded-sm underline underline-offset-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
        >
          terms
        </Link>{' '}
        and{' '}
        <Link
          href="/privacy"
          className="rounded-sm underline underline-offset-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
        >
          privacy policy
        </Link>
        .
      </p>
    </div>
  );
}

/**
 * The form-level error. Icon plus text, never colour alone (WCAG 1.4.1), and
 * `role="alert"` so it is announced the moment it appears.
 */
function FormAlert({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-2.5 rounded-lg border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/8 p-3 text-sm leading-relaxed text-[var(--danger-text)]"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
