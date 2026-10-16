/**
 * Reading OTP codes out of the local mail server.
 *
 * The Supabase CLI stack runs Mailpit on 54324 and every OTP the app sends lands
 * there. That makes it possible to drive the **real** sign-in flow — request a
 * code, read the code, type the code — rather than forging a session with the
 * admin API.
 *
 * The difference matters. Faking a session tests the pages behind auth; it does
 * not test auth. Three of the nastiest bugs in this project's history were in
 * that seam: the access-token hook stamping every user `seeker`, the OTP template
 * emailing a magic link instead of a code, and `safeNext` sending every new user
 * past the role chooser. None of them would have been caught by a forged cookie.
 */

const MAILPIT = process.env.E2E_MAILPIT_URL ?? 'http://127.0.0.1:54324';

type MailpitMessage = { ID: string; To: Array<{ Address: string }>; Created: string };

async function json<T>(path: string): Promise<T> {
  const res = await fetch(`${MAILPIT}${path}`);
  if (!res.ok) throw new Error(`mailpit ${path} → ${res.status}`);
  return (await res.json()) as T;
}

/** Start from a clean mailbox so "the newest message" is unambiguous. */
export async function clearMailbox(): Promise<void> {
  await fetch(`${MAILPIT}/api/v1/messages`, { method: 'DELETE' }).catch(() => {
    // A missing mail server is worth failing on, but not here — the poll below
    // produces a far clearer error than a delete that quietly threw.
  });
}

/**
 * Poll for the newest message to an address and pull the six-digit code out.
 *
 * Polling rather than a fixed wait: OTP delivery is usually instant and
 * occasionally is not, and a `waitForTimeout` long enough to be reliable is long
 * enough to make the suite tedious.
 */
export async function readOtp(address: string, timeoutMs = 15_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  let lastSeen = 0;

  while (Date.now() < deadline) {
    const { messages } = await json<{ messages: MailpitMessage[] }>(
      `/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`,
    );
    lastSeen = messages?.length ?? 0;

    if (lastSeen > 0) {
      const newest = messages[0]!;
      const body = await json<{ Text: string; HTML: string }>(`/api/v1/message/${newest.ID}`);
      const source = `${body.Text ?? ''}\n${body.HTML ?? ''}`;

      // The template uses {{ .Token }} deliberately — a magic link cannot be
      // typed into the OTP field, which is how this broke once before.
      const match = source.match(/\b(\d{6})\b/);
      if (match) return match[1]!;

      throw new Error(
        `Mail arrived for ${address} but contained no 6-digit code. ` +
          `Check supabase/templates/magic_link.html still uses {{ .Token }}.`,
      );
    }

    await new Promise((r) => setTimeout(r, 400));
  }

  throw new Error(
    `No OTP for ${address} within ${timeoutMs}ms (saw ${lastSeen} messages). ` +
      `Is the Supabase stack running? Mailpit expected at ${MAILPIT}.`,
  );
}
