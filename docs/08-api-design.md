# Noor — API Design

## 1. Shape of the API

There are three surfaces, and each exists for a reason:

| Surface                                    | Used for                                                   | Why not the others                                                                            |
| ------------------------------------------ | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **Server Actions**                         | All app mutations                                          | Progressive enhancement, no client fetch layer, typed end-to-end, no public endpoint to abuse |
| **Query functions** (`features/*/queries`) | All reads, called from RSCs                                | Reads happen during render; an HTTP hop would be pure latency                                 |
| **Route Handlers**                         | OAuth callback, webhooks, cron, OG images, sitemap, health | These are genuinely HTTP-shaped: called by browsers/third parties, not by our own UI          |

No REST/tRPC layer for our own client. Adding one would mean serialising data the server already holds
during render — cost with no benefit in an RSC app.

## 2. The action contract

Every mutation goes through one wrapper. This is the single place auth, validation, rate limiting,
bot-checking and auditing are applied — so none of them can be forgotten.

```ts
// lib/actions/create-action.ts
type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: ErrorCode; message: string; fields?: Record<string, string[]> } };

type ActionConfig<S extends ZodSchema> = {
  schema?: S;
  auth?: 'public' | 'authenticated' | AppRole[]; // default: 'authenticated'
  rateLimit?: { bucket: string; limit: number; windowSec: number; by?: 'user' | 'ip' };
  turnstile?: boolean; // required on all `auth: 'public'` writes
  audit?: { action: string; subject?: (input) => { type: string; id: string } };
};

export function createAction<S, T>(cfg: ActionConfig<S>, handler: (ctx, input) => Promise<T>);
```

Pipeline order (fail fast, cheapest check first):
`rate limit → auth → role → Turnstile → Zod parse → handler → audit write → revalidate`.

Error codes: `UNAUTHENTICATED · FORBIDDEN · VALIDATION · RATE_LIMITED · NOT_FOUND · CONFLICT ·
ILLEGAL_TRANSITION · UPLOAD_FAILED · INTERNAL`. Errors are returned as values, never thrown across the
RSC boundary — a thrown error becomes an opaque digest in production and destroys the UX.

**The handler never trusts input for ownership.** `ctx.userId` comes from `supabase.auth.getUser()`
(server-verified), never from a client-supplied field, and every write is additionally constrained by RLS.

## 3. Server Actions

### Auth — `features/auth/actions`

| Action             | Input                                          | Auth          | Rate limit           | Notes                                                                            |
| ------------------ | ---------------------------------------------- | ------------- | -------------------- | -------------------------------------------------------------------------------- |
| `requestEmailOtp`  | `{ email }`                                    | public        | 3 / 15min / ip+email | Turnstile; identical response whether or not the account exists (no enumeration) |
| `verifyEmailOtp`   | `{ email, token }`                             | public        | 5 / 15min            | Sets session cookie; returns `next` route                                        |
| `signInWithGoogle` | `{ next? }`                                    | public        | 10 / min             | Returns PKCE authorize URL                                                       |
| `signOut`          | —                                              | authenticated | —                    | Revokes session, clears cookies                                                  |
| `selectRole`       | `{ role: 'seeker' \| 'scholar' }`              | authenticated | 5 / hour             | Cannot self-assign `moderator`/`admin` — enum excludes them at the schema level  |
| `updateAccount`    | `{ fullName, avatarUrl?, locale?, timezone? }` | authenticated | 20 / hour            |                                                                                  |
| `deleteAccount`    | `{ confirm: 'DELETE' }`                        | authenticated | 3 / day              | Soft-deletes, unlists, schedules purge, revalidates sitemap                      |

### Onboarding — `features/onboarding/actions`

`saveIdentityStep` · `saveCredentialsStep` · `saveExpertiseStep` · `saveServicesStep` ·
`saveLocationStep` · `saveAvailabilityStep` · `saveBioStep` — all `auth: ['scholar']`, all idempotent
upserts on `scholars` + child tables, all recompute `completion_score` and return it so the meter updates
without a refetch.

| Action           | Notes                                                                                                                                                                                                    |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `uploadDocument` | Returns a **signed upload URL** for `sanad-documents/{uid}/…`; the file never transits our server. Server records the row after client confirms. Max 10MB, `pdf/jpeg/png/webp` only, magic-byte checked. |
| `deleteDocument` | Blocked if attached to a `pending` verification request                                                                                                                                                  |
| `publishProfile` | Requires `completion_score >= 60`; sets `status='listed'`, `published_at`; revalidates `scholar:{id}`, `city:{id}`, sitemap                                                                              |
| `unlistProfile`  | Instant, no approval (TS-7); purges ISR tags                                                                                                                                                             |

### Booking — `features/booking/actions`

| Action            | Input                                                                                                 | Auth            | Guards                                                                                                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createBooking`   | `{ scholarId, serviceId, mode, startsOn?, endsOn?, preferredTime?, budgetMin?, budgetMax?, message }` | authenticated   | 5/day/user, 2/day/user→same scholar; scholar must be `listed`; service must be offered; **TS-2**: if `service.involves_minors` and scholar not `document_verified` → `FORBIDDEN` |
| `acceptBooking`   | `{ bookingId }`                                                                                       | scholar (owner) | Trigger enforces transition; sets `contact_unlocked_at`; opens conversation                                                                                                      |
| `declineBooking`  | `{ bookingId, reason }`                                                                               | scholar (owner) | Returns 3 alternate scholars for the seeker's notification                                                                                                                       |
| `confirmBooking`  | `{ bookingId, agreedAmountMinor, currency, ratePeriod, startsOn }`                                    | either party    | Records agreed terms                                                                                                                                                             |
| `completeBooking` | `{ bookingId }`                                                                                       | either party    | Fires review invite                                                                                                                                                              |
| `cancelBooking`   | `{ bookingId, reason }`                                                                               | either party    | Records `cancelled_by`                                                                                                                                                           |
| `markNoShow`      | `{ bookingId }`                                                                                       | either party    | Distinct terminal state, never merged with cancelled                                                                                                                             |
| `requestCallback` | `{ scholarId, phone, preferredWindow }`                                                               | authenticated   | 3/day                                                                                                                                                                            |

`createBooking` is idempotent on `(seeker, scholar, service, day)` — a double-tap on a flaky mobile
connection must not create two enquiries.

### Verification — `features/verification/actions`

`submitVerification` (scholar; blocked by the DB `exclude` constraint if one is open) ·
`withdrawVerification` (scholar) · `approveVerification` / `rejectVerification` / `requestMoreInfo`
(`['moderator','admin']`, audited, **self-approval blocked in the RPC**) ·
`getDocumentSignedUrl` (owner or staff, 60s TTL, access logged).

### Reviews / messaging / notifications / admin

`submitReview` · `replyToReview` (scholar, one reply) · `reportReview` ·
`sendMessage` (participants only; redacts phone/email patterns until `contact_unlocked_at`) ·
`markConversationRead` · `markNotificationRead` · `markAllNotificationsRead` ·
`updateNotificationPreferences` · `toggleBookmark` · `saveSearch` · `deleteSavedSearch` ·
`submitContactForm` (public + Turnstile) · `subscribeNewsletter` (public + double opt-in) ·
`suspendUser` · `unsuspendUser` · `hideReview` · `resolveReport` · `featureScholar` (all staff) ·
`upsertTestimonial` · `deleteTestimonial` · `upsertCity` · `setCityActive` (**admin only**).
All audited.

**The testimonial pair is the exception, and the database is why.** `testimonials_admin_write`
(migration 0006) is `for all to authenticated using (is_admin()) with check (is_admin())`, so a
moderator's write matches no rows however the action is configured — this line said "all staff" and
was corrected to match the boundary rather than the boundary loosened to match the line, which is
the same move made in the opposite direction for suspension below. It is also the right split:
curating what the home page quotes in a family's own voice is an editorial act, not triage.
`/admin/testimonials` therefore reads for staff and writes for admins, and the action reports the
zero-row result as a refusal rather than as a silent success.

**The city pair is admin-only for the same structural reason** (`cities_admin_insert` /
`cities_admin_update` are `is_admin()`, migration 0038) and lives in `features/search/actions.ts`
rather than in `features/admin`, which is reads-only. That is deliberate: the slice that owns the
cities _reads_ owns the cache tags a write has to invalidate (`cities`, plus `city:<slug>` for the two
per-city result sets, which carry `scholars` and `city:<slug>` and **not** `cities`). A rename
invalidates both the old and the new slug. `upsertCity` goes through `admin_upsert_city()`, a
`security invoker` function that exists only because `cities.location` is a geography PostgREST
returns opaquely; `setCityActive` is a single-column update, because a toggle that had to resend the
whole row would clobber a concurrent edit. There is no delete action, and there is no DELETE grant
behind one.

**"Staff", not "admin".** This line read "all admin" and three sources then disagreed with each
other: `suspend_user()` and `resolve_report()` both gate on `is_staff()`, and §3 "Moderation" of
`10-dashboard-flows.md` lists suspend and hide-content in the _moderator's_ triage set. A moderator
who cannot suspend cannot do triage, so `moderator` is the floor and the two safeguarding-partition
exceptions (`resolve_report` on a safeguarding row, `resolveContactMessage` on a safeguarding topic)
are enforced in SQL rather than by the role on the action. Suspension and review-hiding are one
action each with a boolean, not the two names above: the audit trail, the rate limit and the reason
rule are identical for both directions.

## 4. Query functions (server-only reads)

```ts
// features/search/queries.ts
searchScholars(params: SearchParams): Promise<{ items: ScholarSummary[]; total: number; facets: Facets }>
// → single supabase.rpc('search_scholars', …) call; cached with tags ['scholars', `city:${id}`]

// features/scholars/queries.ts
getScholarBySlug(slug)          // profile + titles + services + languages + institutions + availability
getScholarReviews(id, page)
getSimilarScholars(id, limit)
getFeaturedScholars(limit)
getPopularCities(limit)
getPlatformStats()              // cached 1h — counts for the trust strip

// features/booking/queries.ts
getBookingsForScholar(userId, status?) · getBookingsForSeeker(userId, status?) · getBookingDetail(id)

// features/admin/queries.ts
getVerificationQueue(filters) · getAdminStats(range) · getReports(status)
listPeople(filters) · listScholars(filters) · listBookings(filters) · getBookingFunnel()
listReviews(filters) · listRequests() · listTestimonials()
listCities(search?)        // → admin_list_cities(); a geography cannot come back through PostgREST
listAuditEvents(filters)   // ← named getAuditLog in the plan; keyset, not offset
```

`listAuditEvents()` is the only read of `audit_log`, and it does **not** query the table: the table
has no policy and no client grant and keeps none, so the read goes through `read_audit_log()`
(migration 0037, `docs/04-data-model.md` §17). The guarantees that matter — no `ip`/`user_agent` in
the return type, the safeguarding partition, payload redaction — are in the function, not in the
query wrapper or the page.

Per-request dedupe uses React `cache()`. Public reads use the **`'use cache'` directive** with
`cacheTag()` + `cacheLife()` (Next 16 — `unstable_cache` is superseded, ADR-001):

```ts
export async function getScholarBySlug(slug: string) {
  'use cache';
  cacheLife('days');
  cacheTag(`scholar:${slug}`);
  // …
}
```

Mutations call **`updateTag('scholar:{slug}')`** — read-your-writes, so an edit is visible immediately —
and reserve `revalidateTag(tag, 'hours')` for tolerant aggregates like stats and featured lists.
Never `revalidatePath('/')`, which would nuke the whole tree.

Anything reading `cookies()` — i.e. every authenticated read — cannot be cached and must render inside a
`<Suspense>` boundary. The build fails otherwise, which is the behaviour we want.

## 5. Route Handlers

| Route                                 | Method | Purpose                                                                                                              |
| ------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------- |
| `/auth/callback`                      | GET    | OAuth PKCE `exchangeCodeForSession`, then redirect to validated `next` (open-redirect guarded against an allow-list) |
| `/auth/confirm`                       | GET    | Email OTP token_hash verification fallback                                                                           |
| `/api/webhooks/resend`                | POST   | Delivery/bounce events; **HMAC signature verified before parsing**                                                   |
| `/api/cron/expire-bookings`           | POST   | `pending` older than 14 days → `expired`; Vercel Cron secret required                                                |
| `/api/cron/nudge`                     | POST   | 48h unanswered-enquiry nudge; 24h onboarding-resume email                                                            |
| `/api/cron/reconcile-aggregates`      | POST   | Recompute rating/count/scholar_count; alert on drift                                                                 |
| `/api/og`                             | GET    | Dynamic OG image (edge, immutable cache)                                                                             |
| `/scholars/[slug]/opengraph-image`    | GET    | Per-scholar OG card                                                                                                  |
| `/sitemap.xml` + `/sitemaps/[id].xml` | GET    | Index + chunks of 45k URLs, streamed                                                                                 |
| `/robots.txt`                         | GET    | Disallows `/dashboard`, `/admin`, `/api`, `/auth`                                                                    |
| `/api/health`                         | GET    | DB + storage reachability                                                                                            |

Every non-public handler verifies a shared secret **in constant time** and returns `404` (not `401`) on
failure — an unauthenticated caller learns nothing about which endpoints exist.

## 6. Rate limiting

```ts
interface RateLimiter {
  check(key: string, limit: number, windowSec: number): Promise<RateLimitResult>;
}
```

Default implementation: a Postgres **rolling window** (sliding log) over `rate_limits`, in
`check_rate_limit()` (migration 0047). Each _allowed_ hit is a row; a check takes a per-key
transaction-scoped advisory lock, counts the hits in the trailing `windowSec` seconds, and records a
new one only if it fits — so a limit holds over **every** window, wherever it starts. It replaced a
clock-aligned fixed window (0011) under which "3 per 15 min" meant "3 per clock quarter-hour", and a
burst straddling a boundary got six. Refusals are not recorded (retrying cannot extend a lockout), and
`resetAt` is when the oldest counted hit leaves the window — the real wait, which `lib/rate-limit/retry.ts`
turns into "about N minutes" / "about N hours". Fails closed in the caller. No Redis at launch;
swapping in Upstash is one binding change (D7).

Buckets: `otp:email` 3/15m · `otp:verify` 5/15m · `booking:create` 5/d · `booking:pair` 2/d ·
`message:send` 60/h · `search` 120/m/ip · `contact` 3/h/ip · `upload` 20/h · `report` 10/d ·
`admin:testimonial` 60/h · `admin:city` 60/h (both inline specs rather than named buckets — a staff
limit is a runaway-script guard, not an abuse control).

Identity is `user:{uid}` when authenticated, else a salted hash of IP — raw IPs are never stored.

## 7. Validation & type flow

```
Zod schema  ──inferred──▶  Action input type
     │
     └──shared with──▶ react-hook-form resolver (client)   ← one schema, both sides
Supabase generated types  ──▶  Row types  ──mapped──▶  View-models  ──▶  Components
```

`supabase gen types typescript` runs in CI and the diff must be committed — a schema change that isn't
reflected in `types/database.ts` fails the build. Components never see a raw row (rule 2 in
`07-component-inventory.md`).

## 8. Realtime channels

| Channel                   | Event                                        | Subscribers       | Auth                              |
| ------------------------- | -------------------------------------------- | ----------------- | --------------------------------- |
| `conversation:{id}`       | `INSERT` on `messages`                       | Both participants | RLS on the table gates the stream |
| `user:{id}:notifications` | `INSERT` on `notifications`                  | The user          | RLS                               |
| `admin:verification`      | `INSERT`/`UPDATE` on `verification_requests` | Staff             | RLS                               |

Realtime is authorised by the same RLS policies as REST — there is no second authorisation model to keep
in sync. Subscriptions are torn down on unmount and paused when the tab is hidden.
