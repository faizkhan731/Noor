import { readFileSync } from 'node:fs';

/**
 * The small amount of direct database access the suite needs.
 *
 * Only for **preconditions and cleanup**, never for assertions: a test that
 * checks the database has not checked the product, and this codebase already has
 * 136 pgTAP assertions for the database itself. What these do is make the suite
 * re-runnable, which matters more than it sounds — a suite that passes once and
 * then fails is worse than no suite, because the second run looks like a
 * regression and everyone stops trusting it.
 */

/**
 * Playwright does not read `.env.local`, and Next only injects it into the app
 * process. The config's `webServer` inherits it; this file does not.
 */
export function loadEnvLocal(): Record<string, string> {
  try {
    const raw = readFileSync('.env.local', 'utf8');
    return Object.fromEntries(
      raw
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#'))
        .map((line) => {
          const eq = line.indexOf('=');
          // Values may be quoted — the local Supabase keys are. An unstripped
          // quote turns the URL into an unparseable string, which is how this
          // first failed.
          const value = line
            .slice(eq + 1)
            .trim()
            .replace(/^['"]|['"]$/g, '');
          return [line.slice(0, eq).trim(), value];
        }),
    );
  } catch {
    return {};
  }
}

function serviceRole(): { url: string; key: string } {
  const env = loadEnvLocal();
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      'E2E needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local. ' +
        'Is the local Supabase stack running (`pnpm db:start`)?',
    );
  }

  return { url, key };
}

/**
 * Removes enquiries this suite created.
 *
 * Sending one is not idempotent by design: `createBooking` refuses a second
 * enquiry to the same scholar for the same service on the same day, which is a
 * good rule — it stops a seeker spamming a scholar and it is exactly what a
 * frustrated double-click would otherwise produce. It also means a spec that
 * sends an enquiry succeeds once and is then rejected for the rest of the day,
 * including by every later test in the same run.
 *
 * So the specs that send one clean up after themselves. Matching on the run
 * marker keeps this surgical: seeded fixtures and anything a human created while
 * poking at the local stack are untouched.
 */
export async function deleteEnquiries(marker: string): Promise<void> {
  const { url, key } = serviceRole();
  const headers = { apikey: key, Authorization: `Bearer ${key}` };

  // `return=representation` so we learn which bookings went: their notifications
  // have no foreign key to cascade through — only a `url` — and were left behind
  // as "New enquiry" items that all opened a 404.
  const res = await fetch(
    `${url}/rest/v1/bookings?message=like.*${encodeURIComponent(marker)}*&select=id`,
    { method: 'DELETE', headers: { ...headers, Prefer: 'return=representation' } },
  );

  if (!res.ok) {
    throw new Error(`Could not clean up enquiries for ${marker} (${res.status}).`);
  }

  const deleted = (await res.json()) as { id: string }[];
  if (deleted.length === 0) return;

  // A prefix match, not equality: a decline links to `…/<id>#alternatives`.
  const prefixes = deleted.map((b) => `url.like./dashboard/requests/${b.id}*`).join(',');
  const notes = await fetch(`${url}/rest/v1/notifications?or=(${encodeURIComponent(prefixes)})`, {
    method: 'DELETE',
    headers,
  });
  if (!notes.ok) {
    throw new Error(`Could not clean up enquiry notifications for ${marker} (${notes.status}).`);
  }
}

/**
 * Requests-board rows a spec created, and the notifications that point at them.
 *
 * Deleting a request cascades to its applications and their conversations, but
 * notifications reference it only by `url` or by `data->>requestId` — so they
 * are removed explicitly, or every scholar's inbox fills with links to a 404.
 */
export async function deleteRequests(marker: string): Promise<void> {
  const { url, key } = serviceRole();
  const headers = { apikey: key, Authorization: `Bearer ${key}` };

  const found = await fetch(
    `${url}/rest/v1/requests?title=like.*${encodeURIComponent(marker)}*&select=id`,
    { headers },
  );
  if (!found.ok) throw new Error(`Could not find requests for ${marker} (${found.status}).`);
  const ids = ((await found.json()) as { id: string }[]).map((r) => r.id);
  if (ids.length === 0) return;

  // Prefix matches, as for enquiries, so a link with a fragment is caught too.
  const prefixes = ids
    .flatMap((id) => [
      `url.like./dashboard/opportunities/${id}*`,
      `url.like./dashboard/my-requests/${id}*`,
    ])
    .join(',');
  for (const filter of [
    `or=(${encodeURIComponent(prefixes)})`,
    `data->>requestId=in.(${ids.join(',')})`,
  ]) {
    const res = await fetch(`${url}/rest/v1/notifications?${filter}`, {
      method: 'DELETE',
      headers,
    });
    if (!res.ok) throw new Error(`Could not clean up request notifications (${res.status}).`);
  }

  const res = await fetch(`${url}/rest/v1/requests?id=in.(${ids.join(',')})`, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) throw new Error(`Could not clean up requests for ${marker} (${res.status}).`);
}

/** Every enquiry any run of this suite has ever left behind. */
export async function deleteAllE2eEnquiries(): Promise<void> {
  await deleteEnquiries('e2e-');
}

/**
 * Reports and contact messages this suite created.
 *
 * Neither blocks a re-run the way a duplicate enquiry does — there is no unique
 * constraint on either — but both land in a staff queue, and a local
 * `/admin/reports` with ninety identical synthetic rows in it is a queue nobody
 * will look at again. Matched on the run marker, so seeded fixtures and anything a
 * human filed while poking at the local stack are untouched.
 */
export async function deleteE2eModerationRows(): Promise<void> {
  const { url, key } = serviceRole();
  const headers = { apikey: key, Authorization: `Bearer ${key}` };

  for (const path of [`reports?details=like.*e2e-*`, `contact_messages?message=like.*e2e-*`]) {
    const res = await fetch(`${url}/rest/v1/${path}`, { method: 'DELETE', headers });
    if (!res.ok) {
      throw new Error(`Could not clean up ${path.split('?')[0]} (${res.status}).`);
    }
  }
}

/**
 * `otp:email` allows three requests per fifteen minutes per IP, and this suite
 * signs in three accounts from one address. Without clearing, the first retry of
 * any run exhausts the bucket and every subsequent sign-in fails with "too many
 * attempts" — which reads like a broken login rather than a spent test budget.
 */
export async function clearRateLimits(bucket: string | null = null): Promise<void> {
  const { url, key } = serviceRole();

  const res = await fetch(`${url}/rest/v1/rpc/clear_rate_limits`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_bucket: bucket }),
  });

  if (!res.ok) {
    throw new Error(
      `Could not clear rate limits (${res.status}). Has migration 0026 been applied? ` +
        `Run \`pnpm db:reset\`.`,
    );
  }
}

/**
 * Releases the two enquiry caps so a spec can send another one.
 *
 * `createBooking` carries **two** limits, both per *day*: `booking:create` at
 * 5/user and `booking:pair` at 2/user→same scholar (`docs/08-api-design.md` §3).
 * They are correct for a human and impossible for a suite that performs a day's
 * worth of enquiries in ninety seconds — the pair cap refused this suite's third
 * send to the seeded scholar the moment it was wired up, with "try again in about
 * 906 minutes".
 *
 * Note this is the *counter*, which is a separate thing from the rows.
 * `deleteEnquiries()` releases the database's `bookings_dedupe_ix`
 * (one per scholar per service per day); it cannot decrement a fixed-window
 * counter, so both releases are needed and neither substitutes for the other.
 *
 * This does not weaken any assertion: the limiter is fully wired in the app under
 * test, still fails closed, and its behaviour — ordering, identifier shape, the
 * collapse of an unusable scope — is asserted in `tests/unit/rate-limit-scope.test.ts`.
 * What is removed here is only the suite's own accumulated spend.
 */
export async function releaseEnquiryLimits(): Promise<void> {
  await clearRateLimits('booking:create');
  await clearRateLimits('booking:pair');
}

/**
 * The seeded accounts a review fixture needs.
 *
 * `bilal@example.test` because that is the account `auth.setup.ts` signs in as for
 * the `scholar` role, and the right of reply can only be exercised by the scholar
 * the review is about.
 */
export const REVIEW_FIXTURE_IDS = {
  seeker: '33333333-3333-4333-8333-333333333301',
  scholar: '11111111-1111-4111-8111-111111111101',
} as const;

async function postRow<T>(table: string, row: Record<string, unknown>): Promise<T> {
  const { url, key } = serviceRole();

  const res = await fetch(`${url}/rest/v1/${table}`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify(row),
  });

  if (!res.ok) {
    throw new Error(`Could not seed ${table} (${res.status}): ${await res.text()}`);
  }

  return (await res.json())[0] as T;
}

/**
 * A completed engagement, optionally with a review already on it.
 *
 * The seed contains **no bookings and no reviews** — deliberately, because several
 * pgTAP suites count rows in both tables and a permanent fixture would make an
 * assertion about the seed rather than about the invariant. So the reviews rail is
 * given its fixture here, per run, and `deleteEnquiries(marker)` takes it away
 * again: `reviews.booking_id` and `conversations.booking_id` both cascade, and the
 * `reviews_refresh_rating` / `bookings_refresh_stats` triggers recompute the
 * scholar's aggregates from scratch on DELETE, so the teardown really does restore
 * the counters rather than leaving them drifted.
 *
 * `status: 'completed'` is set on INSERT rather than transitioned into.
 * `bookings_enforce_transition` is `BEFORE UPDATE OF status`, so a direct insert is
 * legitimate — and driving pending → accepted → confirmed → completed through the
 * product would make this fixture a second, slower copy of
 * `03-enquiry-lifecycle.spec.ts`.
 */
export async function createCompletedBooking(
  marker: string,
  serviceId: number,
): Promise<{ bookingId: string }> {
  const row = await postRow<{ id: string }>('bookings', {
    seeker_id: REVIEW_FIXTURE_IDS.seeker,
    scholar_id: REVIEW_FIXTURE_IDS.scholar,
    service_id: serviceId,
    mode: 'online',
    status: 'completed',
    completed_at: new Date().toISOString(),
    message: `Fixture for the reviews rail. ${marker}`,
  });

  return { bookingId: row.id };
}

export async function createReviewOn(
  bookingId: string,
  body: string,
): Promise<{ reviewId: string }> {
  const row = await postRow<{ id: string }>('reviews', {
    booking_id: bookingId,
    scholar_id: REVIEW_FIXTURE_IDS.scholar,
    author_id: REVIEW_FIXTURE_IDS.seeker,
    rating: 5,
    knowledge: 5,
    punctuality: 4,
    title: 'Fixture review',
    body,
  });

  return { reviewId: row.id };
}

/**
 * Testimonials this suite created.
 *
 * These are the one fixture that shows up on the **public home page**, so a leaked
 * row is not merely clutter in a queue — it is synthetic marketing copy in front of
 * every visitor to the local build. Matched on the run marker inside the quote.
 */
export async function deleteE2eTestimonials(): Promise<void> {
  const { url, key } = serviceRole();

  const res = await fetch(`${url}/rest/v1/testimonials?quote=like.*e2e-*`, {
    method: 'DELETE',
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });

  if (!res.ok) {
    throw new Error(`Could not clean up testimonials (${res.status}).`);
  }
}

/**
 * Cities this suite created.
 *
 * A leaked row is worse than clutter here: an active city is a public landing page,
 * a `/[country]/[state]/[city]/[category]` subtree and a sitemap entry, so a
 * forgotten fixture would appear in the local site's own sitemap and in the "other
 * cities" mesh on every real city page. It would also skew
 * `cities_admin.test.sql`'s counts.
 *
 * Through the service role, which is the **only** role that can delete one:
 * migration 0038 deliberately grants no DELETE to `authenticated` and writes no
 * DELETE policy, because five foreign keys are `on delete set null`. That asymmetry
 * is the point — the product cannot do this, and the test harness can.
 */
export async function deleteE2eCities(): Promise<void> {
  const { url, key } = serviceRole();

  const res = await fetch(`${url}/rest/v1/cities?slug=like.e2e-*`, {
    method: 'DELETE',
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });

  if (!res.ok) {
    throw new Error(`Could not clean up cities (${res.status}).`);
  }
}

/**
 * Saved searches are keyed by their canonical query (migration 0048), and a test
 * that saves one has no free-text marker to find it by — so these address the
 * row by owner and exact query JSON, which is unique.
 */
function savedSearchFilter(userId: string, query: Record<string, string | string[]>): string {
  return `user_id=eq.${userId}&query=eq.${encodeURIComponent(JSON.stringify(query))}`;
}

/**
 * Moves a saved search's watermark into the past, so scholars published since
 * then count as new matches for it. A precondition, not an assertion: the alert
 * job, the notification and the page that shows it are all exercised for real.
 */
export async function backdateSavedSearch(
  userId: string,
  query: Record<string, string | string[]>,
  iso: string,
): Promise<string> {
  const { url, key } = serviceRole();
  const res = await fetch(`${url}/rest/v1/saved_searches?${savedSearchFilter(userId, query)}`, {
    method: 'PATCH',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({ created_at: iso, last_notified_at: null }),
  });
  if (!res.ok) throw new Error(`Could not backdate the saved search (${res.status}).`);
  const rows = (await res.json()) as { id: string }[];
  if (rows.length !== 1)
    throw new Error(`Expected one saved search to backdate, found ${rows.length}.`);
  return rows[0]!.id;
}

/**
 * The saved search, and every alert it produced.
 *
 * Alerts are matched by owner, kind and the label quoted in their body — not by
 * `data->>savedSearchId` — because a spec that removes the saved search through
 * the UI leaves no row to look the id up from, and alerts deliberately outlive
 * the search that sent them (they are history, and their link still works).
 * Matching by id is how a previous run's alert survived into the next one.
 */
export async function deleteSavedSearch(
  userId: string,
  query: Record<string, string | string[]>,
  label: string,
): Promise<void> {
  const { url, key } = serviceRole();
  const headers = { apikey: key, Authorization: `Bearer ${key}` };

  const alerts = await fetch(
    `${url}/rest/v1/notifications?user_id=eq.${userId}&kind=eq.system` +
      `&body=like.${encodeURIComponent(`*“${label}”*`)}`,
    { method: 'DELETE', headers },
  );
  if (!alerts.ok) throw new Error(`Could not delete saved-search alerts (${alerts.status}).`);

  const res = await fetch(`${url}/rest/v1/saved_searches?${savedSearchFilter(userId, query)}`, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) throw new Error(`Could not delete the saved search (${res.status}).`);
}

/** Runs the saved-search alert job the way Vercel Cron does. */
export async function runSavedSearchCron(baseUrl: string): Promise<{ notified: number }> {
  const secret = loadEnvLocal().CRON_SECRET ?? process.env.CRON_SECRET;
  if (!secret) {
    throw new Error(
      'CRON_SECRET is not set in .env.local, so the saved-search alert job cannot be driven.\n' +
        'Set any value there; the server under test reads the same file.',
    );
  }
  const res = await fetch(`${baseUrl}/api/cron/saved-searches`, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  if (!res.ok) throw new Error(`The alert job answered ${res.status}: ${await res.text()}`);
  return (await res.json()) as { notified: number };
}
