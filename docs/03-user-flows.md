# Noor — User Flows

Flows are written as state transitions, not screen tours. Each names its **failure branches**, because
those are where marketplaces actually leak.

---

## UF-1 · Seeker: discover → enquire (the money flow)

```
Landing (/)
  └─ hero search  [category, city]
        ↓ GET /scholars?category=hafiz&city=lucknow   (server-rendered, URL is the state)
  Results
        ├─ refine filters ──────────┐  (URL push, RSC re-render, no client fetch)
        │                           ↓
        ├─ empty result ──→ "No verified Hafiz in Lucknow yet"
        │                     ├─ widen radius 50km   (primary action, pre-computed count)
        │                     ├─ switch to online-capable
        │                     └─ notify-me on new match  → saved_searches
        │
        └─ open profile  /scholars/[slug]
              ├─ not signed in → CTA "Send enquiry" opens auth sheet (intent preserved in
              │                  `?next=` + draft stashed server-side; NEVER lose the typed message)
              ├─ signed in → enquiry composer
              │      service · mode(online/offline) · date range · budget · message
              │        ↓ server action  createBooking()
              │        ├─ rate limit hit  → friendly cool-down, draft retained
              │        ├─ validation fail → inline field errors
              │        └─ ok → booking(status=pending) + notification + email to scholar
              └─ bookmark / share / report
```

**Decision — auth is deferred to the last possible moment.** Requiring signup before browsing kills a
directory. Auth is demanded only at `createBooking`, and the composed message survives the round-trip.

**Failure branch that matters most:** scholar never replies. Mitigations: 48h auto-nudge to scholar,
72h "suggest 3 similar scholars" email to seeker, and response-rate surfaced on the profile.
Both reminders are sent at most once per enquiry by the daily maintenance cron (migration 0045); the
72h message names the suggested scholars and links to them on the enquiry page. Selection and ordering
are in docs/10 §2.

---

## UF-2 · Scholar: signup → published profile

```
/become-a-scholar  (benefits, honest expectations, verification explained)
   ↓ Get started
Auth (email OTP | Google) → role = scholar
   ↓
Onboarding wizard  /onboarding/scholar/[step]     ← every step autosaves to `scholars` draft
  1 Identity      name, gender, DOB, photo
  2 Credentials   titles[] (multi), institutions, years        ← multi-title is the norm, not the exception
  3 Expertise     languages[], specialisations[], maslak?, madhhab?
  4 Services      services[] + teaches_gender + involves_minors
  5 Location      city, relocate?, online?, offline?, radius
  6 Availability  weekly rules + timezone
  7 Documents     certificates → private bucket
  8 Bio & video   bio, intro video
   ↓
Profile review screen — completion meter + "what's missing"
   ├─ Publish now (allowed at ≥60% complete, status=listed, verification=email_verified)
   └─ Submit for Sanad verification  → verification_requests(pending)
   ↓
Dashboard  (empty state → "3 things to do to get your first enquiry")
```

**Decision — publishing is NOT gated on verification.** Gating it stalls supply behind our review SLA.
Unverified profiles list, but rank lower, are visually distinct, and are barred from `involves_minors`
services (TS-2). Trust is expressed by _ordering and labelling_, not by hiding.

**Abandonment reality:** this wizard is 8 steps on a phone. Every step writes server-side on blur;
a scholar who drops at step 4 resumes at step 4 from any device, and gets one resume email at 24h.

---

## UF-3 · Scholar: enquiry → completion

```
Notification (in-app + email)  →  /dashboard/requests
   ↓ open request  (seeker contact details hidden until accepted — TS-1)
   ├─ Decline  [reason: unavailable | out of area | not my service | rate | other]  → status=declined
   │             seeker notified + shown 3 alternates immediately
   │             (same service, same city or online, verified first; the reason reorders —
   │              out of area → online first, rate → within budget first; docs/10 §2)
   ├─ Ask a question → conversation opens (contacts still redacted)
   └─ Accept → status=accepted
         → contact details revealed to BOTH parties
         → conversation unlocked
         → "Message the student" and "Start video lesson" appear on the enquiry card, the
           enquiry page and the message thread (ADR-014); the seeker gets "Message your teacher"
           and "Join video lesson". A teacher who has connected Google (Settings, or the prompt
           on the accepted enquiry) gets a Google Meet created on their own account when they
           tap "Start video lesson", and both people then see "Join Google Meet" (ADR-015)
         ↓ agree terms  → Confirm  (status=confirmed, agreed amount + schedule recorded)
         ↓ engagement occurs off-platform
         ↓ either party marks Complete  (status=completed)
              → review invitation to seeker (T+1h, reminder T+72h)
              → scholar completion counter++
```

**The whole path in plain words.** Seeker sends an enquiry and is shown three steps: the teacher is
told; they accept or decline (14 days to reply); once accepted you can message them and join video
lessons, and contact details are shared. The teacher finds it under Enquiries, the bell and
"Needs you today", and chooses *Accept and reply* or *Decline*. After accepting, both people use the
message thread to agree a time, then open the video lesson in a new tab. That is a Google Meet the teacher's own account created
(when they have connected Google and the site has it configured, ADR-015), otherwise a Jitsi room
whose unguessable name is derived on the server per booking. Either link is shown only to the two
participants of an accepted/confirmed/in-progress booking.

Cancellation is available from `accepted` and `confirmed` with a reason; from `confirmed` it is recorded
against the canceller's reliability stats. `no_show` is a terminal state distinct from `cancelled` because
they mean different things about a person and must not be averaged together.

---

## UF-4 · Admin: verification adjudication

```
/admin/verification  (queue: oldest-first, SLA colour-coded, filter by level requested)
   ↓ open request  — one screen, no tab-hopping:
      left  : document viewer (signed URL, watermarked, zoom)
      right : claimed credentials · institution match against registry ·
              prior decisions on this user · duplicate-photo/phone signals · checklist
   ├─ Approve  → level=document_verified, badge issued+dated, scholar notified, audit row written
   ├─ Request more info → status=info_requested + templated message (does NOT reset queue position)
   └─ Reject  → reason code (illegible | mismatch | expired | unverifiable institution | suspected forgery)
                 → scholar notified with the reason and a resubmit path
                 → forgery ⇒ account flagged for review, not silently banned
```

Every terminal action writes an immutable `audit_log` row. Rejections are appealable once. Admins cannot
approve their own or a linked account (enforced in the RPC, not the UI).

---

## UF-5 · Auth (all entry points)

```
Any protected action
  → middleware: refresh session cookie
      ├─ session valid   → check role claim → allow | 403 page (never a blank redirect loop)
      └─ no session      → /login?next=<encoded original URL>

/login
  ├─ Email OTP → enter email → 6-digit code → verifyOtp
  │     (code, not magic link: magic links break inside Gmail/Instagram in-app browsers,
  │      which is where a large share of this audience lives)
  └─ Google → PKCE → /auth/callback → exchangeCodeForSession → next
        ↓
  profiles row exists?  ── no → create (trigger on auth.users) → /onboarding/role
                        └─ yes → role known? → route to next | role-home
```

Post-login routing precedence: `next` param → incomplete onboarding → role home
(`admin → /admin`, `scholar → /dashboard`, `seeker → /`).

---

## UF-6 · Seeker: post-booking review

```
Booking completed → notification + email (T+1h)
   ↓ /reviews/new?booking=<id>
   overall stars + knowledge/punctuality/communication/conduct + free text
   ↓ server action: assert booking.completed ∧ booking.seeker = auth.uid() ∧ no existing review
   → review created → trigger recomputes scholars.rating_avg/count
   → scholar notified, may post one public reply
```

The DB enforces `unique(booking_id)` and the RLS insert policy re-checks booking ownership and status.
The UI is not the security boundary here — a forged POST must fail at the database.

---

## UF-7 · Moderation

```
Report (profile | review | message)  → reports(status=open)
   → /admin/reports triage
      ├─ dismiss (reason recorded)
      ├─ hide content + notify author
      ├─ suspend account (duration, reason)  → sessions revoked, profile unlisted
      └─ escalate to safeguarding (minor-involving) → separate restricted queue,
         restricted to `admin`, never visible to `moderator`
```

Safeguarding reports are deliberately partitioned from general moderation with a stricter role gate.
