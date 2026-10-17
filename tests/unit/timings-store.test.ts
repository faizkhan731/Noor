import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { TimingsRequest } from '@/features/islamic/prayer/aladhan';

/**
 * The browser half of the AlAdhan integration: dedupe, timeout, validation,
 * the localStorage day cache, and — above all — that every failure settles as
 * `error`, which the widget answers by calculating on the device.
 */

class MemoryStorage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

const req: TimingsRequest = {
  dateKey: '2026-10-18',
  lat: 26.8467,
  lng: 80.9462,
  methodId: 1,
  school: 1,
};

const body = (date = '18-10-2026') => ({
  code: 200,
  data: {
    timings: {
      Fajr: '04:50',
      Sunrise: '06:07',
      Dhuhr: '11:51',
      Asr: '15:58',
      Maghrib: '17:35',
      Isha: '18:53',
    },
    date: { gregorian: { date }, hijri: { day: '7', month: { number: 5 }, year: '1448' } },
    meta: { timezone: 'Asia/Kolkata', school: 'HANAFI', method: { id: 1 } },
  },
});

let storage: MemoryStorage;
const realFetch = globalThis.fetch;

async function load() {
  vi.resetModules();
  return import('@/features/islamic/prayer/timings-store');
}

/** Read the entry the way the hook would, through the store's own snapshot. */
async function settled(mod: Awaited<ReturnType<typeof load>>, key: string) {
  const { timingsKey } = await import('@/features/islamic/prayer/aladhan');
  for (let i = 0; i < 50; i += 1) {
    const entry = mod.peekTimings(timingsKey({ ...req, dateKey: key }));
    if (entry && entry.status !== 'loading') return entry;
    await new Promise((r) => setTimeout(r, 0));
  }
  return mod.peekTimings(timingsKey({ ...req, dateKey: key }));
}

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
});
afterEach(() => {
  globalThis.fetch = realFetch;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('timings store', () => {
  it('fetches once per key, however many readers ask', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify(body()))));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const mod = await load();
    mod.requestTimings(req);
    mod.requestTimings(req);
    mod.requestTimings({ ...req });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((await settled(mod, req.dateKey))?.status).toBe('ok');
  });

  it('sends no credentials and no referrer', async () => {
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(new Response(JSON.stringify(body()))),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const mod = await load();
    mod.requestTimings(req);
    const init = fetchMock.mock.calls[0]![1]!;
    expect(init.credentials).toBe('omit');
    expect(init.referrerPolicy).toBe('no-referrer');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('caches a validated day in localStorage and serves it without the network next time', async () => {
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify(body()))),
    ) as unknown as typeof fetch;
    let mod = await load();
    mod.requestTimings(req);
    await settled(mod, req.dateKey);
    expect([...Array(storage.length)].map((_, i) => storage.key(i))).toHaveLength(1);

    const offline = vi.fn(() => Promise.reject(new TypeError('offline')));
    globalThis.fetch = offline as unknown as typeof fetch;
    mod = await load();
    mod.requestTimings(req);
    expect(offline).not.toHaveBeenCalled();
    const entry = await settled(mod, req.dateKey);
    expect(entry?.status === 'ok' && entry.day.times.fajr).toBe('04:50');
  });

  it('ignores a tampered cache entry and refetches', async () => {
    const { timingsKey } = await import('@/features/islamic/prayer/aladhan');
    storage.setItem(
      `noor:aladhan:v1:${timingsKey(req)}`,
      JSON.stringify({ dateKey: req.dateKey, times: { fajr: 'soon' } }),
    );
    const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify(body()))));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const mod = await load();
    mod.requestTimings(req);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('prunes earlier days when it writes', async () => {
    storage.setItem('noor:aladhan:v1:2026-10-17|26.8467,80.9462|m1|s1', '{}');
    storage.setItem('noor:prayer-settings', '{}');
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify(body()))),
    ) as unknown as typeof fetch;
    const mod = await load();
    mod.requestTimings(req);
    await settled(mod, req.dateKey);
    expect(storage.getItem('noor:aladhan:v1:2026-10-17|26.8467,80.9462|m1|s1')).toBeNull();
    expect(storage.getItem('noor:prayer-settings')).toBe('{}');
  });

  it.each([
    ['a network error', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['an HTTP error', () => Promise.resolve(new Response('busy', { status: 503 }))],
    ['a non-JSON body', () => Promise.resolve(new Response('<html>'))],
    [
      'a body for another day',
      () => Promise.resolve(new Response(JSON.stringify(body('17-02-2026')))),
    ],
  ])('settles as error on %s, and caches nothing', async (_label, impl) => {
    globalThis.fetch = vi.fn(impl) as unknown as typeof fetch;
    const mod = await load();
    mod.requestTimings(req);
    expect((await settled(mod, req.dateKey))?.status).toBe('error');
    expect(storage.length).toBe(0);
  });

  it('gives up after the timeout', async () => {
    vi.useFakeTimers();
    globalThis.fetch = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    ) as unknown as typeof fetch;
    const mod = await load();
    mod.requestTimings(req);
    await vi.advanceTimersByTimeAsync(mod.TIMEOUT_MS + 10);
    vi.useRealTimers();
    expect((await settled(mod, req.dateKey))?.status).toBe('error');
  });

  it('still works when storage itself throws', async () => {
    vi.stubGlobal('localStorage', {
      get length(): number {
        throw new Error('denied');
      },
      getItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('denied');
      },
    });
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify(body()))),
    ) as unknown as typeof fetch;
    const mod = await load();
    mod.requestTimings(req);
    expect((await settled(mod, req.dateKey))?.status).toBe('ok');
  });
});
