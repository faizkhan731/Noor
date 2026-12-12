# ADR-015 — Google Meet lessons through the teacher's own Google account

Status: accepted (amends ADR-014: Jitsi becomes the fallback)

## Context

ADR-014 gave every accepted enquiry a Jitsi room. Teachers and students asked for Google Meet, which
they already use and trust. Noor must not hold a Google account of its own to run lessons, and must
not learn anything about a teacher's calendar.

## Decision

A teacher connects their **own** Google account once. When they tap **Start video lesson**, Noor
creates a Calendar event with a Meet conference **on the teacher's calendar**, reads the
`hangoutLink`, stores it against the booking, and both people see **Join Google Meet** (new tab,
`target="_blank" rel="noopener noreferrer"`). The Jitsi room remains the **fallback** whenever Google
is not configured, the teacher has not connected, the token was revoked, or creation fails. Nothing
about the lesson flow depends on Google being available.

- **Scope: `https://www.googleapis.com/auth/calendar.events` only.** Noor can create and edit events;
  it asks for no calendar list, no profile, no email. The UI says so: "Noor can only create meetings —
  it does not read your calendar." (In practice `calendar.events` can also read events; the promise is
  about what Noor's code does. It only ever calls `events.insert`.)
- **Why the teacher's calendar, not a Noor account.** A shared Noor Workspace account would make Noor
  the host of every lesson, put every teacher's sessions in one calendar Noor would then have to
  safeguard, and cap us on a single account's quotas. The teacher owning the meeting is the host
  (they can admit, mute and remove), which is the right power for a teacher with a student.
- **Why no attendees.** The event has no `attendees` and the request sets `sendUpdates=none`. The
  student's email never reaches Google and nobody is mailed an invitation; the link travels inside
  Noor, to the two participants only (PRD TS-1: contact stays gated). The event title is
  `Noor lesson — <service>`: no student name, no booking reference.
- **Idempotent.** One link per booking (`booking_meetings`, primary key `booking_id`). A second tap
  returns the stored link and never creates a second meeting.
- **Flow.** `GET /api/google/connect` (teachers only, `getUser()`-verified, rate-limited) redirects to
  Google with authorization-code + PKCE (S256), `access_type=offline`, `prompt=consent`, and a signed
  `state` bound to the user id and a nonce held in an httpOnly cookie. `GET /api/google/callback`
  re-verifies the user, the signature, expiry and the cookie nonce, exchanges the code with the PKCE
  verifier, requires the granted scope to include `calendar.events`, encrypts and stores the refresh
  token, and clears the cookie (which is what makes `state` single-use). The route is the one
  permitted use of `src/app/api` beyond webhooks, like the sign-in OAuth callback. **Disconnect** is
  a `createAction` that deletes the stored token and revokes it at Google (best effort).
- **Mutations** all go through `createAction()`: `booking.start_lesson` (rate limit, auth, role
  scholar, Zod, handler, audit) and `google.disconnect`. The booking is read with the caller's own
  client so RLS decides participation; the caller must be the booking's scholar and the status must be
  accepted/confirmed/in_progress.

## Token storage

The refresh token is a long-lived credential to someone's Google account, so it is handled as one:

- Encrypted with **AES-256-GCM** before it touches the database: `v1.<iv>.<ciphertext>.<tag>`, random
  12-byte IV, the user id as authenticated data (a row copied onto another user fails to decrypt).
  Key: `GOOGLE_TOKEN_ENCRYPTION_KEY`, 32 random bytes in base64, server-only, never `NEXT_PUBLIC_`.
  The same key (through a purpose-bound HMAC) signs the OAuth `state`.
- Table `google_connections` has RLS on, **no policy, no grant to `anon` or `authenticated`**. Only
  the service role reads it (`createAdminClient()`), from `src/lib/google/` which is `server-only`.
  Owners learn "am I connected?" from `my_google_connection()`, a boolean.
- The link lives in `booking_meetings`, **not** a column on `bookings`: `bookings` is table-level
  UPDATE for the parties, so a teacher could otherwise write any URL. Parties may only read; a CHECK
  accepts only `https://meet.google.com/...`.
- Tokens are never logged. Access tokens are fetched per use and not stored. Account erasure deletes
  the connection.
- Rotating or losing the key makes every stored token undecryptable: each teacher is treated as
  not connected and reconnects. Nothing breaks; lessons fall back to Jitsi meanwhile.

## The Google verification caveat (read before launch)

While the OAuth consent screen is in **Testing**, only listed **test users (max 100)** can connect,
and **refresh tokens expire after 7 days** (the teacher sees "connection expired" and reconnects;
Noor marks the connection invalid on `invalid_grant` and falls back to Jitsi). `calendar.events` is a
**sensitive scope**: for public use the app must be published and pass **Google's OAuth verification**
(privacy policy URL, homepage, domain verification, a scope justification, and a demo video). Until
then, treat Google Meet as an invited-teachers feature. Jitsi covers everyone else.

## Google Cloud setup (exact steps)

1. Open <https://console.cloud.google.com/>, **New project** (e.g. "Noor"), select it.
2. **APIs & Services → Library → Google Calendar API → Enable.**
3. **APIs & Services → OAuth consent screen** → User type **External** → Create. Fill app name, user
   support email, developer contact email. Publishing status stays **Testing**.
4. **Scopes → Add or remove scopes** → add `https://www.googleapis.com/auth/calendar.events` → Save.
5. **Test users → Add users**: add each teacher's Google address (max 100).
6. **APIs & Services → Credentials → Create credentials → OAuth client ID** → Application type
   **Web application**. Under **Authorized redirect URIs** add:
   - `http://localhost:3001/api/google/callback`
   - `https://<your production/Vercel domain>/api/google/callback`
     (it must equal `NEXT_PUBLIC_SITE_URL` + `/api/google/callback` exactly; add each preview domain
     you intend to test on the same way).
7. Copy the client ID and secret into the environment:
   `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and generate
   `GOOGLE_TOKEN_ENCRYPTION_KEY` with `openssl rand -base64 32`. Set all three (or none). Restart the
   server. Boot logs a "degraded features" warning if only some are set; it never refuses to start.

## Alternatives considered

- **A Noor-owned Workspace account creating every meeting**: rejected (above).
- **Meet REST API (`spaces.create`)**: simpler, but needs the `meetings.space.created` scope and is
  less widely available; Calendar `events.insert` with `conferenceData` is the long-standing route.
- **Attendees on the event**: would email an invitation and put the student's address in Google.
  Rejected.
- **A `meeting_url` column on `bookings`**: writable by the teacher. Rejected for `booking_meetings`.

## Consequences

- A second provider means two code paths; `LessonInfo.provider` (`google-meet` | `jitsi`) carries it
  to the UI, and the Jitsi base URL stays `siteConfig.videoLessons.roomBaseUrl`.
- The Meet link is a bearer secret, like the Jitsi one; the safety note stays beside every button.
- A concurrent double tap can, rarely, create two Calendar events; only the first link is kept.
- Revoking at Google on erasure is not done (the stored token is deleted, the grant remains listed in
  the teacher's Google account until they remove it).
