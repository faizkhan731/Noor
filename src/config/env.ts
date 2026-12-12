/**
 * Boot-time environment validation.
 *
 * Every secret in this app already fails closed at the point of use: the rate
 * limiter throws without a salt, Turnstile rejects without a key, the admin
 * client refuses to fall back to the anon key. That is the right behaviour and
 * it is not enough, because *when* they fail matters:
 *
 *   - a missing `RATE_LIMIT_SALT` is discovered by the first user to send an
 *     enquiry, as a 500;
 *   - a missing `TURNSTILE_SECRET_KEY` silently rejects every public write, so
 *     the symptom is "nobody can contact anyone" with nothing in the logs but
 *     one line printed hours ago;
 *   - a missing `NEXT_PUBLIC_SITE_URL` **never fails at all**. It falls back to
 *     `http://localhost:3000`, and canonical tags, OpenGraph URLs, the sitemap
 *     and the `.ics` links all quietly point at localhost. Google indexes that.
 *
 * This turns all three into a failed deploy, which is the cheapest place to find
 * them. Pure function, no I/O, no `process.env` read of its own — the caller
 * passes the environment in, so the rules are testable.
 */

export type EnvProblem = {
  variable: string;
  /** `error` fails the boot in production; `warning` degrades a feature. */
  severity: 'error' | 'warning';
  message: string;
};

/** Long enough that a rainbow table over the hashed identifiers is not worth building. */
const MIN_SALT_LENGTH = 32;

export function checkServerEnv(
  env: Record<string, string | undefined>,
  { isProduction }: { isProduction: boolean },
): EnvProblem[] {
  const problems: EnvProblem[] = [];
  const missing = (v: string) => !env[v] || env[v]!.trim() === '';

  const err = (variable: string, message: string) =>
    problems.push({ variable, severity: 'error', message });
  const warn = (variable: string, message: string) =>
    problems.push({ variable, severity: 'warning', message });

  // ── Presence ───────────────────────────────────────────────────────────────
  for (const v of [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
  ]) {
    if (missing(v)) err(v, 'is required — the application cannot reach its database without it.');
  }

  // ── Shape, which is where the interesting mistakes live ────────────────────
  const siteUrl = env.NEXT_PUBLIC_SITE_URL;
  if (missing('NEXT_PUBLIC_SITE_URL')) {
    if (isProduction) {
      err(
        'NEXT_PUBLIC_SITE_URL',
        'is required in production. Without it every canonical URL, OpenGraph tag, ' +
          'sitemap entry and calendar link silently points at http://localhost:3000.',
      );
    }
  } else {
    let parsed: URL | null = null;
    try {
      parsed = new URL(siteUrl!);
    } catch {
      err('NEXT_PUBLIC_SITE_URL', `is not a valid absolute URL: ${siteUrl}`);
    }
    if (parsed && isProduction) {
      if (parsed.protocol !== 'https:') {
        err('NEXT_PUBLIC_SITE_URL', 'must use https in production.');
      }
      if (/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(parsed.hostname)) {
        err('NEXT_PUBLIC_SITE_URL', `points at ${parsed.hostname} in a production build.`);
      }
      if (parsed.pathname !== '/') {
        err(
          'NEXT_PUBLIC_SITE_URL',
          'must be an origin with no path — it is concatenated with absolute paths.',
        );
      }
    }
  }

  // The failure this catches is quiet and total: the "admin" client would run
  // every privileged operation under RLS as an anonymous user, so the
  // verification queue and the cron jobs would return empty rather than error.
  if (
    !missing('SUPABASE_SERVICE_ROLE_KEY') &&
    !missing('NEXT_PUBLIC_SUPABASE_ANON_KEY') &&
    env.SUPABASE_SERVICE_ROLE_KEY === env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    err(
      'SUPABASE_SERVICE_ROLE_KEY',
      'is identical to the anon key. Privileged operations would silently run with no privileges.',
    );
  }

  if (missing('RATE_LIMIT_SALT')) {
    if (isProduction) {
      err(
        'RATE_LIMIT_SALT',
        'is required in production — the rate limiter refuses to hash without it.',
      );
    }
  } else if (env.RATE_LIMIT_SALT!.length < MIN_SALT_LENGTH) {
    err(
      'RATE_LIMIT_SALT',
      `is ${env.RATE_LIMIT_SALT!.length} characters; at least ${MIN_SALT_LENGTH} are needed for the ` +
        'hashed identifiers to resist a dictionary attack.',
    );
  }

  // ── Degraded, not broken ───────────────────────────────────────────────────
  // These already fail closed at the point of use. A warning names the degraded
  // state at boot so it is a known state rather than a mystery.
  if (isProduction && missing('TURNSTILE_SECRET_KEY')) {
    warn(
      'TURNSTILE_SECRET_KEY',
      'is not set. Turnstile fails closed, so every public write will be rejected.',
    );
  }

  // The asymmetric case, and the more dangerous one: with a secret but no site
  // key the widget never renders, so no token is ever produced, so the server
  // rejects **every** public write — sign-in included. Both halves configured
  // looks like success from the outside and is a total outage. An error, not a
  // warning, because unlike the case above nothing about it is degraded-but-
  // working.
  if (!missing('TURNSTILE_SECRET_KEY') && missing('NEXT_PUBLIC_TURNSTILE_SITE_KEY')) {
    err(
      'NEXT_PUBLIC_TURNSTILE_SITE_KEY',
      'is required whenever TURNSTILE_SECRET_KEY is set. Without it the challenge never ' +
        'renders, no token is produced, and every public write — including sign-in — is rejected.',
    );
  }

  if (isProduction && missing('RESEND_API_KEY')) {
    warn(
      'RESEND_API_KEY',
      'is not set. Notification email is disabled — the app works, but nobody is told ' +
        'anything unless they open it.',
    );
  }

  // Sending from an unverified domain is rejected by Resend, so a wrong value
  // here fails every send rather than degrading. Only the shape is checkable.
  if (!missing('RESEND_FROM_EMAIL') && !/@/.test(env.RESEND_FROM_EMAIL!)) {
    err('RESEND_FROM_EMAIL', 'must contain an address, e.g. `Noor <notifications@example.com>`.');
  }

  if (isProduction && missing('CRON_SECRET')) {
    warn(
      'CRON_SECRET',
      'is not set. Scheduled maintenance refuses to run, so bookings will not expire and ' +
        'verification badges will outlive their documents.',
    );
  }

  // Google Meet lessons (ADR-015) are optional. All three variables or none: with
  // any missing the feature is simply off and lessons use the Jitsi room. A
  // present-but-malformed key is a mistake worth naming, but it still only degrades.
  const googleVars = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_TOKEN_ENCRYPTION_KEY'];
  const googleMissing = googleVars.filter(missing);
  if (googleMissing.length > 0 && googleMissing.length < googleVars.length) {
    for (const v of googleMissing) {
      warn(
        v,
        'is not set while other GOOGLE_* variables are. Google Meet lessons are off; ' +
          'lessons use the Noor video room instead.',
      );
    }
  } else if (!missing('GOOGLE_TOKEN_ENCRYPTION_KEY')) {
    const key = Buffer.from(env.GOOGLE_TOKEN_ENCRYPTION_KEY!.trim(), 'base64');
    if (key.length !== 32) {
      warn(
        'GOOGLE_TOKEN_ENCRYPTION_KEY',
        `decodes to ${key.length} bytes; it must be 32 bytes, base64-encoded ` +
          '(`openssl rand -base64 32`). Google Meet lessons are off until it is fixed.',
      );
    }
  }

  return problems;
}

/** Human-readable, because this is the last thing anyone sees before a failed boot. */
export function formatProblems(problems: EnvProblem[]): string {
  return problems
    .map((p) => `  ${p.severity === 'error' ? '✗' : '!'} ${p.variable} ${p.message}`)
    .join('\n');
}
