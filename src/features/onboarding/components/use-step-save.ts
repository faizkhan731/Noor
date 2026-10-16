'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import type { ActionResult } from '@/lib/actions/errors';

import { useResilientRouter } from '@/shared/navigation/resilient-router';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

/**
 * Shared save mechanics for every wizard step.
 *
 * Autosave is **debounced and on-change**, not on-submit. A scholar filling
 * this in on a phone will be interrupted — by a call, a prayer, a flat battery —
 * and losing a step's work to any of those is how someone decides the platform
 * is not worth the effort (docs/03 UF-2).
 *
 * `onSubmit` is the explicit "Save and continue"; `autosave` runs quietly.
 */
export function useStepSave<TInput>(
  action: (input: TInput) => Promise<ActionResult<{ completionScore: number }>>,
  options: { onSaved?: (score: number) => void; debounceMs?: number } = {},
) {
  // Guarded push — see `shared/navigation/resilient-router.ts`.
  const router = useResilientRouter();
  const { debounceMs = 1200 } = options;

  const [state, setState] = useState<SaveState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [score, setScore] = useState<number | null>(null);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  const pendingInput = useRef<TInput | null>(null);
  const mounted = useRef(true);
  // `run` drains queued input by calling itself. Referencing the binding
  // directly inside its own useCallback is a temporal-dead-zone access, so the
  // recursive call goes through a ref that always holds the latest closure.
  const runRef = useRef<((input: TInput) => Promise<boolean>) | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const run = useCallback(
    async (input: TInput): Promise<boolean> => {
      // Never two writes at once — the step actions replace child rows wholesale,
      // so overlapping saves could interleave a delete with the other's insert.
      if (inFlight.current) {
        pendingInput.current = input;
        return false;
      }

      inFlight.current = true;
      setState('saving');
      setError(null);
      setFieldErrors({});

      const result = await action(input);

      inFlight.current = false;
      if (!mounted.current) return result.ok;

      if (!result.ok) {
        setState('error');
        setError(result.error.message);
        setFieldErrors(result.error.fields ?? {});
        return false;
      }

      setState('saved');
      setScore(result.data.completionScore);
      options.onSaved?.(result.data.completionScore);

      // If edits arrived mid-save, apply the latest one now.
      const queued = pendingInput.current;
      pendingInput.current = null;
      if (queued) void runRef.current?.(queued);

      return true;
    },
    [action, options],
  );

  // Assigned in an effect, not during render: writing a ref while rendering is
  // a side effect and breaks under concurrent rendering.
  useEffect(() => {
    runRef.current = run;
  }, [run]);

  const autosave = useCallback(
    (input: TInput) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void run(input), debounceMs);
    },
    [run, debounceMs],
  );

  const saveNow = useCallback(
    async (input: TInput, next?: string) => {
      if (timer.current) clearTimeout(timer.current);
      const okResult = await run(input);
      if (okResult && next) {
        router.push(next);
      }
      return okResult;
    },
    [run, router],
  );

  return { state, error, fieldErrors, score, autosave, saveNow };
}
