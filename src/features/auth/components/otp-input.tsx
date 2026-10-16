'use client';

import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';

import { cn } from '@/lib/utils/cn';

const LENGTH = 6;

/**
 * Six-cell code entry.
 *
 * Behaviour people expect and notice when it is missing: pasting the whole code
 * fills every cell, Backspace on an empty cell steps back, arrow keys move,
 * and a code arriving by SMS/email autofill lands correctly via
 * `autoComplete="one-time-code"`.
 *
 * A single hidden input carries the real value, so the form submits one field
 * rather than six.
 *
 * A change to `clearSignal` empties every cell and returns focus to the first
 * one once the input is enabled again — how the parent says "that code was
 * refused, start over".
 */
export function OtpInput({
  name = 'token',
  onComplete,
  disabled,
  error,
  clearSignal = 0,
}: {
  name?: string;
  onComplete?: (code: string) => void;
  disabled?: boolean;
  error?: boolean;
  clearSignal?: number;
}) {
  const [digits, setDigits] = useState<string[]>(Array(LENGTH).fill(''));
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  // Reset during render rather than in an effect, so the stale digits are never
  // painted. Focus has to wait for an effect: the cells are disabled while the
  // refused verify is still settling, and a disabled input cannot take focus.
  const [seenSignal, setSeenSignal] = useState(clearSignal);
  const [refocus, setRefocus] = useState(false);
  if (clearSignal !== seenSignal) {
    setSeenSignal(clearSignal);
    setDigits(Array(LENGTH).fill(''));
    setRefocus(true);
  }
  useEffect(() => {
    if (!refocus || disabled) return;
    refs.current[0]?.focus();
  }, [refocus, disabled]);

  const commit = (next: string[]) => {
    setDigits(next);
    const code = next.join('');
    if (code.length === LENGTH && !next.includes('')) onComplete?.(code);
  };

  const setAt = (index: number, value: string) => {
    const next = [...digits];
    next[index] = value;
    commit(next);
  };

  const handleChange = (index: number, raw: string) => {
    const value = raw.replace(/\D/g, '');
    if (!value) {
      setAt(index, '');
      return;
    }
    // Typing over a filled cell, or autofill dropping several digits at once.
    if (value.length > 1) {
      const next = [...digits];
      for (let i = 0; i < value.length && index + i < LENGTH; i += 1) {
        next[index + i] = value[i]!;
      }
      commit(next);
      refs.current[Math.min(index + value.length, LENGTH - 1)]?.focus();
      return;
    }
    setRefocus(false);
    setAt(index, value);
    if (index < LENGTH - 1) refs.current[index + 1]?.focus();
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      e.preventDefault();
      setAt(index - 1, '');
      refs.current[index - 1]?.focus();
    }
    if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      refs.current[index - 1]?.focus();
    }
    if (e.key === 'ArrowRight' && index < LENGTH - 1) {
      e.preventDefault();
      refs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, LENGTH);
    if (!text) return;
    e.preventDefault();
    const next = Array(LENGTH).fill('');
    for (let i = 0; i < text.length; i += 1) next[i] = text[i]!;
    commit(next);
    refs.current[Math.min(text.length, LENGTH - 1)]?.focus();
  };

  return (
    <div>
      <input type="hidden" name={name} value={digits.join('')} />
      <div
        className="mx-auto grid max-w-sm grid-cols-6 gap-2 sm:gap-2.5"
        role="group"
        aria-label="Verification code"
      >
        {digits.map((digit, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            value={digit}
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={handlePaste}
            onFocus={(e) => e.target.select()}
            disabled={disabled}
            inputMode="numeric"
            // Only the first cell advertises one-time-code; browsers fill the
            // rest from it, and repeating the hint makes some of them fight.
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            maxLength={1}
            aria-label={`Digit ${i + 1} of ${LENGTH}`}
            aria-invalid={error ? true : undefined}
            className={cn(
              'h-14 w-full min-w-0 rounded-xl border bg-surface text-center text-2xl font-semibold text-foreground tabular-nums shadow-xs sm:h-16',
              'transition-[border-color,background-color,box-shadow] duration-200 motion-reduce:transition-none',
              'hover:border-primary/40 focus-visible:border-primary focus-visible:shadow-md',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]',
              'disabled:opacity-50',
              error
                ? 'border-[var(--color-danger)]'
                : digit
                  ? 'border-primary/60 bg-primary-subtle/40'
                  : 'border-border-strong',
            )}
          />
        ))}
      </div>
    </div>
  );
}
