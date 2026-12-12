import { describe, expect, it } from 'vitest';

import { checkServerEnv, formatProblems } from '@/config/env';

const VALID = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://abcdefgh.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-value',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-key-value',
  NEXT_PUBLIC_SITE_URL: 'https://noor.example',
  RATE_LIMIT_SALT: 'x'.repeat(40),
  TURNSTILE_SECRET_KEY: 'turnstile-secret',
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: 'turnstile-site-key',
  CRON_SECRET: 'cron-secret',
  RESEND_API_KEY: 're_test_key',
};

const errorsFor = (env: Record<string, string | undefined>, isProduction = true) =>
  checkServerEnv(env, { isProduction })
    .filter((p) => p.severity === 'error')
    .map((p) => p.variable);

const warningsFor = (env: Record<string, string | undefined>, isProduction = true) =>
  checkServerEnv(env, { isProduction })
    .filter((p) => p.severity === 'warning')
    .map((p) => p.variable);

describe('checkServerEnv', () => {
  it('passes a fully configured production environment', () => {
    expect(checkServerEnv(VALID, { isProduction: true })).toEqual([]);
  });

  it('reports every missing required variable, not just the first', () => {
    // Reporting one at a time turns a misconfigured deploy into several.
    const errors = errorsFor({});
    expect(errors).toContain('NEXT_PUBLIC_SUPABASE_URL');
    expect(errors).toContain('NEXT_PUBLIC_SUPABASE_ANON_KEY');
    expect(errors).toContain('SUPABASE_SERVICE_ROLE_KEY');
    expect(errors).toContain('NEXT_PUBLIC_SITE_URL');
    expect(errors).toContain('RATE_LIMIT_SALT');
  });

  it('treats an empty string as missing', () => {
    expect(errorsFor({ ...VALID, RATE_LIMIT_SALT: '   ' })).toContain('RATE_LIMIT_SALT');
  });

  describe('NEXT_PUBLIC_SITE_URL — the one that fails silently', () => {
    it('rejects localhost in a production build', () => {
      // Without this the sitemap, canonical tags and .ics links all point at a
      // machine nobody can reach, and nothing ever errors.
      expect(errorsFor({ ...VALID, NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' })).toContain(
        'NEXT_PUBLIC_SITE_URL',
      );
      expect(errorsFor({ ...VALID, NEXT_PUBLIC_SITE_URL: 'https://127.0.0.1:3000' })).toContain(
        'NEXT_PUBLIC_SITE_URL',
      );
    });

    it('requires https in production', () => {
      expect(errorsFor({ ...VALID, NEXT_PUBLIC_SITE_URL: 'http://noor.example' })).toContain(
        'NEXT_PUBLIC_SITE_URL',
      );
    });

    it('rejects a trailing path, which would double up on concatenation', () => {
      expect(errorsFor({ ...VALID, NEXT_PUBLIC_SITE_URL: 'https://noor.example/app' })).toContain(
        'NEXT_PUBLIC_SITE_URL',
      );
    });

    it('rejects a value that is not a URL at all', () => {
      expect(errorsFor({ ...VALID, NEXT_PUBLIC_SITE_URL: 'noor.example' })).toContain(
        'NEXT_PUBLIC_SITE_URL',
      );
    });

    it('tolerates http://localhost outside production', () => {
      expect(
        checkServerEnv(
          { ...VALID, NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' },
          { isProduction: false },
        ),
      ).toEqual([]);
    });
  });

  it('catches the service-role key being set to the anon key', () => {
    // The nastiest of these: the admin client would run every privileged call
    // under RLS as an anonymous user, so queues and cron jobs return empty
    // rather than erroring.
    const env = { ...VALID, SUPABASE_SERVICE_ROLE_KEY: VALID.NEXT_PUBLIC_SUPABASE_ANON_KEY };
    expect(errorsFor(env)).toContain('SUPABASE_SERVICE_ROLE_KEY');
  });

  it('rejects a from-address with no @', () => {
    expect(errorsFor({ ...VALID, RESEND_FROM_EMAIL: 'Noor' })).toContain('RESEND_FROM_EMAIL');
    expect(errorsFor({ ...VALID, RESEND_FROM_EMAIL: 'Noor <a@b.com>' })).not.toContain(
      'RESEND_FROM_EMAIL',
    );
  });

  it('rejects a rate-limit salt too short to resist a dictionary attack', () => {
    expect(errorsFor({ ...VALID, RATE_LIMIT_SALT: 'short' })).toContain('RATE_LIMIT_SALT');
  });

  it('fails when Turnstile has a secret but no site key', () => {
    // The asymmetric misconfiguration: the widget never renders, no token is
    // produced, and the server rejects every public write including sign-in.
    // It looks configured from the outside and is a total outage.
    const env = { ...VALID, NEXT_PUBLIC_TURNSTILE_SITE_KEY: undefined };
    expect(errorsFor(env)).toContain('NEXT_PUBLIC_TURNSTILE_SITE_KEY');
  });

  it('does not complain when neither Turnstile key is set', () => {
    // Both absent is a coherent state: the widget renders nothing and the
    // server skips in development, warns in production.
    const env = {
      ...VALID,
      TURNSTILE_SECRET_KEY: undefined,
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: undefined,
    };
    expect(errorsFor(env)).toEqual([]);
  });

  it('warns rather than fails for features that degrade closed', () => {
    // Turnstile and the cron secret already refuse to operate without a key.
    // Naming the degraded state at boot makes it a known state, not a mystery.
    const env = {
      ...VALID,
      TURNSTILE_SECRET_KEY: undefined,
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: undefined,
      RESEND_API_KEY: undefined,
      CRON_SECRET: undefined,
    };
    expect(errorsFor(env)).toEqual([]);
    expect(warningsFor(env)).toEqual(['TURNSTILE_SECRET_KEY', 'RESEND_API_KEY', 'CRON_SECRET']);
  });

  it('does not nag about optional keys outside production', () => {
    const env = {
      ...VALID,
      TURNSTILE_SECRET_KEY: undefined,
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: undefined,
      RESEND_API_KEY: undefined,
      CRON_SECRET: undefined,
    };
    expect(checkServerEnv(env, { isProduction: false })).toEqual([]);
  });
});

describe('formatProblems', () => {
  it('names each variable on its own line with a severity marker', () => {
    const out = formatProblems(checkServerEnv({}, { isProduction: true }));
    expect(out.split('\n').length).toBeGreaterThan(1);
    expect(out).toContain('✗');
    expect(out).toContain('NEXT_PUBLIC_SITE_URL');
  });
});

describe('Google Meet variables (optional, ADR-015)', () => {
  const key = Buffer.alloc(32, 1).toString('base64');
  const GOOGLE = {
    GOOGLE_CLIENT_ID: 'id',
    GOOGLE_CLIENT_SECRET: 's',
    GOOGLE_TOKEN_ENCRYPTION_KEY: key,
  };

  it('none set: nothing to report, and never an error', () => {
    expect(checkServerEnv(VALID, { isProduction: true })).toEqual([]);
  });

  it('all set and well-formed: nothing to report', () => {
    expect(checkServerEnv({ ...VALID, ...GOOGLE }, { isProduction: true })).toEqual([]);
  });

  it('partially set degrades with a warning, never a boot failure', () => {
    const env = { ...VALID, ...GOOGLE, GOOGLE_CLIENT_SECRET: '' };
    expect(errorsFor(env)).toEqual([]);
    expect(warningsFor(env)).toEqual(['GOOGLE_CLIENT_SECRET']);
  });

  it('a key that is not 32 bytes is a warning, not an error', () => {
    const env = { ...VALID, ...GOOGLE, GOOGLE_TOKEN_ENCRYPTION_KEY: 'c2hvcnQ=' };
    expect(errorsFor(env)).toEqual([]);
    expect(warningsFor(env)).toEqual(['GOOGLE_TOKEN_ENCRYPTION_KEY']);
  });
});
