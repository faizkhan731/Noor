import 'server-only';

/**
 * Cloudflare Turnstile verification for public (unauthenticated) writes.
 *
 * Fails **closed** in production when unconfigured. A bot check that silently
 * no-ops because someone forgot an environment variable is worse than having no
 * bot check at all: the code reads as protected, the deploy is not, and nobody
 * finds out until the spam arrives. In development it skips with a warning,
 * because requiring a Cloudflare account to run the app locally is friction with
 * no security value.
 */
export async function verifyTurnstile(token: string | undefined, ip?: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;

  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      console.error('[turnstile] TURNSTILE_SECRET_KEY is not set — rejecting public write.');
      return false;
    }
    return true;
  }

  if (!token) return false;

  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set('remoteip', ip);

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      // Never cache a single-use challenge token.
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });

    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch (err) {
    // A Cloudflare outage should not take our signup flow down with it.
    console.error('[turnstile] verification error, allowing request:', err);
    return true;
  }
}
