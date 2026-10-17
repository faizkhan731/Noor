'use client';

import { useCallback, useSyncExternalStore } from 'react';

import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  SETTINGS_KEY,
  type PrayerSettings,
} from './config';

/**
 * The prayer settings as one external store, shared by every reader on the page.
 *
 * The widget owns the controls, but the Hijri adjustment it now carries is read
 * by the companion's date and the Ramadan countdown in the *other* card. A store
 * rather than lifted state keeps both cards Server Components with client
 * leaves, and `useSyncExternalStore` gives the hydration guarantee for free: the
 * server snapshot is `DEFAULT_SETTINGS`, so the first client render matches the
 * server's HTML exactly and the stored choice is applied in the render after.
 *
 * Another tab changing the settings updates this one through the `storage`
 * event.
 */
let snapshot: PrayerSettings | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function onStorage(event: StorageEvent) {
  if (event.key !== null && event.key !== SETTINGS_KEY) return;
  snapshot = loadSettings();
  emit();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (listeners.size === 1) window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

/** Read once, then served from memory — the snapshot must be referentially stable. */
function getSnapshot(): PrayerSettings {
  snapshot ??= loadSettings();
  return snapshot;
}

const getServerSnapshot = () => DEFAULT_SETTINGS;

export function usePrayerSettings(): [PrayerSettings, (patch: Partial<PrayerSettings>) => void] {
  const settings = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const update = useCallback((patch: Partial<PrayerSettings>) => {
    snapshot = { ...getSnapshot(), ...patch };
    saveSettings(snapshot);
    emit();
  }, []);
  return [settings, update];
}
