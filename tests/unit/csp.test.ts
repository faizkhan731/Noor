import { describe, expect, it } from 'vitest';

import { ALADHAN_ORIGIN as WIDGET_ALADHAN_ORIGIN } from '@/features/islamic/prayer/aladhan';
import { ALADHAN_ORIGIN, buildCsp } from '@/lib/security/csp';

const parse = (csp: string): Record<string, string> =>
  Object.fromEntries(
    csp.split('; ').map((d) => {
      const [name, ...rest] = d.split(' ');
      return [name!, rest.join(' ')];
    }),
  );

describe('buildCsp', () => {
  const SUPABASE = 'https://abcdefgh.supabase.co';

  it('names every directive that has a default of "anything"', () => {
    // A directive that is absent falls back to default-src, and the ones below
    // do not — omitting them is how a policy looks strict and is not.
    const d = parse(buildCsp({ supabaseUrl: SUPABASE }));
    for (const key of ['base-uri', 'form-action', 'frame-ancestors', 'object-src']) {
      expect(d[key], `${key} must be stated explicitly`).toBeDefined();
    }
  });

  it('forbids the directives that have no legitimate use here', () => {
    const d = parse(buildCsp({ supabaseUrl: SUPABASE }));
    expect(d['object-src']).toBe("'none'");
    expect(d['frame-ancestors']).toBe("'none'");
    expect(d['frame-src']).toBe("'none'");
  });

  it('confines form posts and base URLs to our own origin', () => {
    const d = parse(buildCsp({ supabaseUrl: SUPABASE }));
    expect(d['form-action']).toBe("'self'");
    expect(d['base-uri']).toBe("'self'");
  });

  it('allows Supabase over both https and wss, the AlAdhan API, and nothing else, on connect-src', () => {
    const d = parse(buildCsp({ supabaseUrl: SUPABASE }));
    expect(d['connect-src']).toBe(
      `'self' ${SUPABASE} wss://abcdefgh.supabase.co https://api.aladhan.com`,
    );
    expect(d['connect-src']).not.toContain('*');
  });

  it('does not widen to a wildcard when the Supabase URL is missing or malformed', () => {
    // The dangerous failure is a policy that silently permits every origin.
    for (const bad of [undefined, '', 'not a url', '://///']) {
      const d = parse(buildCsp({ supabaseUrl: bad }));
      expect(d['connect-src'], `input: ${String(bad)}`).toBe("'self' https://api.aladhan.com");
      expect(d['img-src']).not.toContain('*');
    }
  });

  it('permits Supabase storage on img-src, for avatars', () => {
    const d = parse(buildCsp({ supabaseUrl: SUPABASE }));
    expect(d['img-src']).toContain(SUPABASE);
    expect(d['img-src']).toContain('data:');
  });

  it('never serves unsafe-eval in production', () => {
    expect(buildCsp({ supabaseUrl: SUPABASE, isDev: false })).not.toContain('unsafe-eval');
    expect(buildCsp({ supabaseUrl: SUPABASE, isDev: true })).toContain('unsafe-eval');
  });

  it('keeps script-src inline-only — no external origin may serve script', () => {
    // 'unsafe-inline' is a documented trade (ADR-002). Permitting a third-party
    // *origin* would not be, so this pins the source list.
    const d = parse(buildCsp({ supabaseUrl: SUPABASE }));
    expect(d['script-src']).toBe("'self' 'unsafe-inline'");
  });

  it('upgrades insecure requests in production but not in development', () => {
    // localhost serves plain http; upgrading there 404s every asset.
    expect(buildCsp({ isDev: false })).toContain('upgrade-insecure-requests');
    expect(buildCsp({ isDev: true })).not.toContain('upgrade-insecure-requests');
  });

  it('emits each directive exactly once', () => {
    // A repeated directive is not merged — the first occurrence wins and the
    // second is ignored, which makes a policy silently different from its source.
    const names = buildCsp({ supabaseUrl: SUPABASE })
      .split('; ')
      .map((d) => d.split(' ')[0]);
    expect(names.length).toBe(new Set(names).size);
  });

  it('produces a single-line header value', () => {
    expect(buildCsp({ supabaseUrl: SUPABASE })).not.toMatch(/[\r\n]/);
  });
});

/**
 * ADR-011: the prayer widget fetches AlAdhan from the browser, because its inputs
 * (city, method, madhab) are the visitor's own settings in localStorage. That is
 * one exact https origin on connect-src — and nothing more.
 */
describe('buildCsp — AlAdhan (ADR-011)', () => {
  const SUPABASE = 'https://abcdefgh.supabase.co';

  it('is exactly https://api.aladhan.com — no wildcard, no parent domain, no scheme-only source', () => {
    expect(ALADHAN_ORIGIN).toBe('https://api.aladhan.com');
    const sources = parse(buildCsp({ supabaseUrl: SUPABASE }))['connect-src']!.split(' ');
    const aladhan = sources.filter((s) => s.includes('aladhan'));
    expect(aladhan).toEqual(['https://api.aladhan.com']);
    expect(sources.some((s) => s === 'https:' || s.includes('*'))).toBe(false);
  });

  it('is the same origin the widget fetches from', () => {
    // Two constants because lib/ may not import features/; this keeps them in step.
    expect(WIDGET_ALADHAN_ORIGIN).toBe(ALADHAN_ORIGIN);
  });

  it('appears on connect-src only — it can never serve script, frames, images or styles', () => {
    const d = parse(buildCsp({ supabaseUrl: SUPABASE, turnstile: true, isDev: true }));
    for (const [name, value] of Object.entries(d)) {
      if (name === 'connect-src') continue;
      expect(value, `${name} mentions AlAdhan`).not.toContain('aladhan');
    }
  });
});

describe('buildCsp — Turnstile', () => {
  const SUPABASE = 'https://abcdefgh.supabase.co';
  const CF = 'https://challenges.cloudflare.com';

  it('permits nothing third-party when Turnstile is not configured', () => {
    const csp = buildCsp({ supabaseUrl: SUPABASE, turnstile: false });
    expect(csp).not.toContain(CF);
    expect(parse(csp)['frame-src']).toBe("'none'");
  });

  it('permits the challenge script and its frame when it is', () => {
    // Both are needed: Turnstile loads a script which then opens an iframe.
    // Allowing only the script produces a widget that renders and never solves.
    const d = parse(buildCsp({ supabaseUrl: SUPABASE, turnstile: true }));
    expect(d['script-src']).toContain(CF);
    expect(d['frame-src']).toBe(CF);
  });

  it('widens nothing else when Turnstile is enabled', () => {
    const off = parse(buildCsp({ supabaseUrl: SUPABASE, turnstile: false }));
    const on = parse(buildCsp({ supabaseUrl: SUPABASE, turnstile: true }));
    for (const key of Object.keys(off)) {
      if (key === 'script-src' || key === 'frame-src') continue;
      expect(on[key], `${key} changed`).toBe(off[key]);
    }
  });
});

/**
 * `upgrade-insecure-requests` is conditional on the origin actually being TLS.
 *
 * On an `http://` origin there is no secure version to upgrade *to*, and the
 * directive is not merely useless there — the browser rewrites every same-origin
 * subresource and prefetch to `https://`, the plain-HTTP server cannot answer, and
 * each one fails with `ERR_SSL_PROTOCOL_ERROR`. That is what a production build
 * served locally over HTTP does, which is how the E2E suite runs: Next's prefetch of
 * the primary call to action on `/join` was failing exactly this way.
 *
 * Production is always https (`instrumentation.ts` refuses to boot otherwise), so a
 * deployed policy is unchanged. These tests pin both halves so nobody "simplifies"
 * it back to unconditional and reintroduces the local breakage, or drops it from
 * production and loses a real protection.
 */
describe('upgrade-insecure-requests follows the origin', () => {
  // Declared locally: the identically-named constant above is scoped to its own
  // describe block.
  const SUPABASE = 'https://abcdefgh.supabase.co';

  it('is present on a secure origin in production', () => {
    expect(buildCsp({ isDev: false, secureOrigin: true })).toContain('upgrade-insecure-requests');
  });

  it('is absent on a plain-HTTP origin, where it only breaks same-origin requests', () => {
    expect(buildCsp({ isDev: false, secureOrigin: false })).not.toContain(
      'upgrade-insecure-requests',
    );
  });

  it('defaults to present, so forgetting the flag fails safe', () => {
    expect(buildCsp({ isDev: false })).toContain('upgrade-insecure-requests');
  });

  it('changes nothing else', () => {
    const secure = parse(buildCsp({ supabaseUrl: SUPABASE, secureOrigin: true }));
    const plain = parse(buildCsp({ supabaseUrl: SUPABASE, secureOrigin: false }));
    for (const key of Object.keys(secure)) {
      // The one directive under test is the one allowed to differ.
      if (key === 'upgrade-insecure-requests') continue;
      expect(plain[key], `${key} changed`).toBe(secure[key]);
    }
    // And nothing new appeared on the plain-HTTP side.
    expect(
      Object.keys(plain).filter((k) => !(k in secure)),
      'a directive exists only on the plain-HTTP policy',
    ).toEqual([]);
  });
});
