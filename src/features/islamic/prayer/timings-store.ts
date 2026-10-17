'use client';

import { useEffect, useSyncExternalStore } from 'react';

import '@/lib/validation/zod-browser';

import type { HijriParts } from '../hijri';
import {
  aladhanDaySchema,
  parseTimingsResponse,
  timingsKey,
  timingsUrl,
  type AladhanDay,
  type TimingsRequest,
} from './aladhan';

/**
 * AlAdhan timings in the browser: one request per (day, place, method, school),
 * shared by every reader on the page, cached in localStorage for the day.
 *
 * - **Deduplicated.** The widget and the companion's Hijri date both read the
 *   same entry; a second reader never starts a second request.
 * - **Bounded.** An `AbortController` gives up after `TIMEOUT_MS`, and a failure
 *   is an `error` entry the widget answers by calculating on the device.
 * - **Cached for the day.** A validated day is written to localStorage under its
 *   key, so a reload, or switching back to a city already seen, costs nothing.
 *   Entries for earlier days are pruned on write. Storage is wrapped in
 *   try/catch throughout — private mode and blocked storage must not break it.
 * - **Re-validated on read.** A stored entry goes back through the Zod schema;
 *   localStorage is user-writable and outlives deploys.
 */

export const TIMEOUT_MS = 6_000;
const STORAGE_PREFIX = 'noor:aladhan:v1:';

export type TimingsEntry =
  { status: 'loading' } | { status: 'ok'; day: AladhanDay } | { status: 'error' };

const LOADING: TimingsEntry = { status: 'loading' };

const entries = new Map<string, TimingsEntry>();
/** The Hijri date AlAdhan reported for each India day — location-independent. */
const hijriByDate = new Map<string, HijriParts>();
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function readStored(key: string): AladhanDay | null {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return null;
    const parsed = aladhanDaySchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function writeStored(key: string, day: AladhanDay) {
  try {
    // Prune anything from an earlier India day first: the keys start with the
    // date, so a plain string comparison orders them.
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const k = localStorage.key(i);
      if (
        k?.startsWith(STORAGE_PREFIX) &&
        k.slice(STORAGE_PREFIX.length, STORAGE_PREFIX.length + 10) < day.dateKey
      ) {
        localStorage.removeItem(k);
      }
    }
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(day));
  } catch {
    // Quota or private mode: the in-memory entry still serves this visit.
  }
}

function settle(key: string, entry: TimingsEntry) {
  entries.set(key, entry);
  if (entry.status === 'ok' && entry.day.hijri) hijriByDate.set(entry.day.dateKey, entry.day.hijri);
  emit();
}

/** Start (or reuse) the request for `req`. Idempotent; safe to call on every render pass. */
export function requestTimings(req: TimingsRequest): void {
  const key = timingsKey(req);
  if (entries.has(key)) return;

  const stored = readStored(key);
  if (stored) {
    settle(key, { status: 'ok', day: stored });
    return;
  }

  entries.set(key, LOADING);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  fetch(timingsUrl(req), {
    signal: controller.signal,
    // Public data, no cookies to send, and no reason to tell a third party
    // which page of ours the visitor is on.
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    headers: { Accept: 'application/json' },
  })
    .then(async (res) => {
      if (!res.ok) throw new Error(`AlAdhan ${res.status}`);
      const day = parseTimingsResponse(await res.json(), req);
      if (!day) throw new Error('AlAdhan response failed validation');
      writeStored(key, day);
      settle(key, { status: 'ok', day });
    })
    .catch(() => {
      // Not logged as an error: an ad blocker, a captive portal or an outage
      // are all ordinary, and the widget has a complete answer without it.
      settle(key, { status: 'error' });
    })
    .finally(() => clearTimeout(timer));
}

/**
 * The entry for `req`, or `null` when there is nothing to request (no city yet,
 * or a method AlAdhan does not offer). `null` on the server, so nothing that
 * depends on it can mismatch during hydration.
 */
export function useAladhanDay(req: TimingsRequest | null): TimingsEntry | null {
  const key = req ? timingsKey(req) : null;

  useEffect(() => {
    if (req) requestTimings(req);
    // `key` captures every field of `req`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return useSyncExternalStore(
    subscribe,
    () => (key ? (entries.get(key) ?? LOADING) : null),
    () => null,
  );
}

/** The Hijri date AlAdhan reported for an India day, once any request for that day has answered. */
export function useAladhanHijri(dateKey: string | null): HijriParts | null {
  return useSyncExternalStore(
    subscribe,
    () => (dateKey ? (hijriByDate.get(dateKey) ?? null) : null),
    () => null,
  );
}

/** The current entry for a key, outside React (tests, debugging). */
export function peekTimings(key: string): TimingsEntry | undefined {
  return entries.get(key);
}
