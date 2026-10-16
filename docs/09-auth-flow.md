# Noor — Authentication & Authorisation Flow

## 1. Providers

| Method                       | Status                | Rationale                                                                                                                                                |
| ---------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Email OTP (6-digit code)** | v1                    | Works everywhere. Magic links break inside Gmail / Instagram / Facebook in-app browsers, which is where a large share of this audience opens email (D8). |
| **Google OAuth**             | v1                    | One tap for the ~60% on Android with an active Google session                                                                                            |
| **Phone OTP**                | Architected, flag off | SMS cost + DLT registration in India makes this a launch-blocker if rushed. `AuthProvider` interface + `phone`/`phone_verified` columns already exist.   |

## 2. Client topology

Three Supabase clients, three jobs. Mixing them is the most common way an app leaks its service key.

| Client  | File                     | Runs in                             | Key                |
| ------- | ------------------------ | ----------------------------------- | ------------------ |
| Browser | `lib/supabase/client.ts` | Client Components                   | anon               |
| Server  | `lib/supabase/server.ts` | RSC, Actions, Handlers              | anon + user cookie |
| Admin   | `lib/supabase/admin.ts`  | Server only, `import 'server-only'` | **service_role**   |

```ts
// lib/supabase/server.ts  (per-request, never module-scoped — a cached client would leak sessions
// between users on a warm lambda)
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient<Database>(URL, ANON_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          /* RSC: refreshed in middleware */
        }
      },
    },
  });
}
```

**`getUser()`, never `getSession()`** for anything authorisation-relevant. `getSession()` reads the cookie
and returns whatever it contains; the cookie is client-writable. `getUser()` verifies the JWT with the
auth server. This distinction is a real privilege-escalation vector, and it is linted for.

## 3. Email OTP sequence

```
User → /login → enters email
   ↓ action requestEmailOtp   [Turnstile · 3 per 15min per ip+email]
supabase.auth.signInWithOtp({ email, options:{ shouldCreateUser: true } })
   ↓ (response is identical whether or not the account exists — no user enumeration)
/verify-otp?email=…   ← 6-cell OtpInput, paste-aware, auto-submit on fill
   ↓ action verifyEmailOtp   [5 per 15min]
supabase.auth.verifyOtp({ email, token, type:'email' })
   ├─ invalid → generic "That code didn't work", attempt counter++, 5 strikes → 15min lock
   └─ valid   → session cookies set (httpOnly, secure, sameSite=lax)
        ↓ trigger already created profiles + user_roles('seeker') on first sign-up
        ↓ post-auth router (§6)
```

Code TTL 10 minutes, single-use. Resend allowed after 45s with a visible countdown.

**Both limits are two-dimensional.** `createAction` applies the per-IP limit (`rateLimitBy: 'ip'`);
the handler then applies a per-**identifier** limit keyed on the normalised, salted-hash email or
phone digits (`features/auth/otp-limits.ts`): 3 requests / 15 min per email, 3 / 30 min per phone,
5 verifications / 15 min per account. Not `createAction`'s scoped limit, because that keys on the
(IP, identifier) _pair_ — rotating IPs would buy a fresh budget against the same account — and reads
input before Zod has normalised it. Both fail closed.

**The resend needs its own Turnstile token.** A token is single-use whether or not the request it
rode on succeeded, so the form renews the challenge after every send, good or bad, and the code
screen mounts its own widget once the countdown ends. Before this the resend went out with no
token and failed `BOT_CHECK` every time.

## 4. Google OAuth (PKCE)

```
[Continue with Google]
  → signInWithOAuth({ provider:'google', options:{ redirectTo:'/auth/callback?next=…',
                       queryParams:{ access_type:'offline', prompt:'consent' } } })
  → Google consent
  → GET /auth/callback?code=…&next=…
       ├─ validate `next` against an allow-list of internal paths   ← open-redirect guard
       ├─ exchangeCodeForSession(code)
       └─ redirect(next)
```

The exchange happens **server-side** in the route handler, so the code verifier never touches client JS.

## 5. Roles & claims

```
auth.users ──trigger──▶ profiles + user_roles('seeker')
                                 │
                    access-token hook stamps claim  user_role
                                 │
                  ┌──────────────┴──────────────┐
             Middleware (route gate)      RLS policies (data gate)
```

| Role        | Granted by                  | Can                                                                             |
| ----------- | --------------------------- | ------------------------------------------------------------------------------- |
| `seeker`    | Automatic on signup         | Browse, enquire, review own completed bookings, bookmark                        |
| `scholar`   | Self-selected in onboarding | Everything a seeker can, plus own profile, requests, documents, availability    |
| `moderator` | Admin only                  | Verification queue, general reports, hide content. **Not** safeguarding reports |
| `admin`     | Admin only, audited         | Everything, incl. role grants, safeguarding queue, audit log                    |

A user may hold several rows in `user_roles`; the hook stamps the highest. `selectRole` accepts only
`seeker | scholar` at the **schema** level, so privilege escalation isn't a check that can be forgotten —
the enum makes it unrepresentable.

## 6. Post-auth routing (single source of truth)

```ts
// lib/auth/redirect.ts — pure, unit-tested
function resolveDestination({ next, role, onboarded, scholarDraft }) {
  if (isInternalPath(next)) return next; // 1. honour intent
  if (role === 'admin' || role === 'moderator') return '/admin'; // 2. staff, before onboarding
  if (!onboarded) return '/onboarding/role';
  if (role === 'scholar' && scholarDraft) return '/onboarding/scholar'; // → next incomplete step
  if (role === 'scholar') return '/dashboard';
  return '/';
}
```

- **Staff are routed before the onboarding check.** Staff roles are granted by an admin, never chosen
  on the role chooser, so `onboarded_at` is routinely null for them; checking it first sent every
  seeded moderator and admin to a chooser that cannot represent their role.
- **`/onboarding/scholar` is a route handler** that loads the draft and redirects to
  `firstIncompleteStep()` — the same function behind the dashboard's "Resume" button. Which step is
  next needs the whole draft, which a pure `lib/` function cannot load. `scholarDraft` comes from
  `readLandingContext()`, read only by the two sign-in exits (OTP verify, OAuth callback) so guards
  on every other page do not pay for the extra query.
- **An absent `next` stays absent** (`optionalNext`, never `safeNext(…, '/')`), on the OAuth leg as
  well as the OTP one. A defaulted `'/'` is honoured as intent and skips every rule below it.

Intent preservation is a conversion feature, not a nicety: a seeker who typed a 200-word enquiry, hit
"Send", and was asked to sign in **must** land back on that composer with the text intact. The draft is
stashed server-side keyed by a signed cookie before the redirect.

## 7. Proxy (formerly middleware)

Next 16 renamed `middleware` → `proxy` and the file runs on the **Node runtime only** (ADR-001). That is
an improvement for us: the Supabase SSR client and the Postgres rate limiter both prefer Node, and we no
longer have to keep the edge-compatible subset in mind.

```ts
// src/proxy.ts (abridged — CSP, cookie forwarding and noindex on every response)
export async function proxy(req: NextRequest) {
  const { response, user, supabase } = await updateSession(req); // refreshes cookies — every match

  const path = req.nextUrl.pathname;
  if (isPublic(path)) return response;

  if (!user) return redirectToLogin(req); // /login?next=<path+search>

  // Role gates from lib/auth/route-access.ts — the same roles the pages' guards demand
  // (a unit test reads every page and fails on drift). Claim only, no DB round trip.
  if (isRoleRefused(path, readRoleClaim(user)))
    return NextResponse.rewrite(new URL('/403', req.url)); // 403: /403 calls forbidden()

  // Detail pages: can this caller see the record? Same read, same RLS as the page.
  const probe = detailProbeFor(path, req.nextUrl.searchParams); // never on prefetches
  if (probe && !(await recordVisible(supabase, probe)))
    return NextResponse.rewrite(new URL('/_not-found', req.url)); // 404

  return response;
}
```

Proxy is a **convenience gate**, not the security boundary — the Next docs are explicit that it should
not be used as a full session/authorization solution. Every protected page re-checks with
`requireUser()` / `requireRole()`, and RLS re-checks again at the database. Three independent layers.

**It is also the only layer that can answer with an honest status (ADR-010).** Every signed-in page
renders inside `DashboardShell`, whose header and sidebar are Suspense boundaries, and under Cache
Components a page's own session read must sit inside one too — so by the time `requireRole()` or
`notFound()` runs, the shell has streamed and the status is committed as `200`. Hence:

| Situation                                                        | Answered by                 | Status                       |
| ---------------------------------------------------------------- | --------------------------- | ---------------------------- |
| Signed out on `/dashboard`, `/admin`, `/onboarding`              | proxy redirect              | `307` → `/login?next=…`      |
| Signed in, wrong role (`/admin/*` non-staff; scholar-only pages) | proxy rewrite `/403`        | `403`, URL kept              |
| Detail page for a record the caller cannot see, or a non-uuid id | proxy rewrite `/_not-found` | `404`, URL kept              |
| Role revoked but JWT claim still stale (proxy let it through)    | `requireRole()`             | client hop to `/403` → `403` |
| Record vanishes between the proxy's check and the page's read    | page `notFound()`           | `200` + `noindex`            |

A rewrite's own `status` is dropped by Next's router, which is why the 403 used to answer `200`; the
status now comes from the target, `/403`, which calls `forbidden()` (`experimental.authInterrupts`)
and is prerendered as a 403. Every response under the three prefixes carries
`X-Robots-Tag: noindex, nofollow`, so even the in-stream cases are never indexable.

## 8. Session handling

- Access token 1h, refresh token rotating, both `httpOnly` `secure` `sameSite=lax`.
- Middleware refreshes on every matched request; RSCs cannot set cookies, hence the `try/catch` in the
  server client.
- `signOut` uses `scope: 'local'` — it ends the session on _this_ device and clears the cookies.
  Signing out on a laptop must not revoke the refresh token on the phone in your pocket.
- Role changes take effect on the next token refresh (≤1h). Where immediacy matters — suspension —
  `suspend_user()` **deletes the account's `auth.sessions` rows in the same transaction** as the
  profile flag, the unlisting and the audit row (migration 0036).

### Why session revocation is done in SQL

This section used to say `suspendUser` calls `auth.admin.signOut(userId, 'global')`. It did, and
**the call never worked.** `GoTrueAdminApi.signOut(jwt, scope)` takes an _access token_, not a user
id: it issues `POST /logout?scope=…` with `Authorization: Bearer <jwt>`. Passing a uuid gets

```
403 {"error_code":"bad_jwt","msg":"invalid JWT: … token contains an invalid number of segments"}
```

measured against the local stack. One copy of the action logged that and returned success; the other
copy had no callers. So for four milestones a suspended account kept a working session while this
document listed the opposite as a control. There is no revoke-by-user-id in the client library, so it
could not be fixed in TypeScript.

Deleting the session row is **stronger** than the global sign-out that was intended, not a fallback.
GoTrue validates the `session_id` claim against `auth.sessions` on every `/user` call, so an
already-issued, still-unexpired, signature-valid access token stops working immediately:

```
403 {"error_code":"session_not_found","msg":"Session from session_id claim in JWT does not exist"}
```

Every Noor path resolves identity through `supabase.auth.getUser()` (`lib/auth/session.ts`), which is
that endpoint — so proxy, `requireUser`/`requireRole` and `createAction()` all see a signed-out user
on the suspended account's very next request. `refresh_tokens.session_id` is `ON DELETE CASCADE`, so
the refresh chain goes with it and the session cannot be re-minted. Being in the same transaction as
the flag also removes the "flagged but still signed in" state the old post-commit network call could
leave behind. `supabase/tests/suspension.test.sql` asserts all of it, because nothing asserted it
before and that is why the original defect survived.

**Residual, stated rather than glossed.** PostgREST validates a JWT's signature and expiry only — it
does not ask GoTrue whether the session still exists. Somebody holding a captured access token who
talks to `/rest/v1` directly, bypassing the app, keeps `auth.uid()` until that token expires (1 h).
Their listing is already gone (`scholars.status = 'suspended'`, so `search_scholars()` drops them)
and the app refuses them, but their own rows remain reachable for that window. Closing it would mean
adding `suspended_at is null` to RLS on every table that a suspended user could still write, which is
a separate decision and is not taken here.

## 9. Auth-specific threat model

| Threat                                 | Control                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------------------------ |
| OTP brute force                        | 5 attempts / 15 min / account **and** per IP, 10-min TTL, single-use, generic text         |
| Inbox / SMS flooding                   | 3 code requests / 15 min / email (30 min / phone) **and** per IP, Turnstile on every send  |
| Contact detail as name or slug         | Signup default name is `New member`, never email/phone; DB guard on `scholars.slug` (0041) |
| User enumeration                       | Identical response and timing for existing vs new email                                    |
| Open redirect after OAuth              | `next` validated against an internal-path allow-list                                       |
| Session fixation                       | Supabase rotates on verify; cookies cleared on sign-out                                    |
| CSRF                                   | Server Actions carry Next's built-in action-ID protection; `sameSite=lax`                  |
| Privilege escalation via `selectRole`  | Zod enum excludes staff roles; RLS blocks `user_roles` writes from clients entirely        |
| Service-key leak                       | `admin.ts` imports `server-only`; a client import breaks the build                         |
| Token in URL                           | OTP codes are typed, never in a query string; OAuth code exchanged server-side             |
| Stale privileges after demotion        | `readSessionContext` takes the **lower** of the claimed and actual role every request      |
| Suspended account keeps acting         | `suspend_user()` deletes `auth.sessions`, so GoTrue rejects the outstanding token (§8)     |
| Captured token used against `/rest/v1` | **Open, ≤1h.** PostgREST checks signature and expiry only — see the residual in §8         |
