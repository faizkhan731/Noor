# Noor — Dashboard Flows

One shell, three role-aware navigations. `/dashboard/*` and `/admin/*` share `DashboardShell`; the nav
config is derived from the role claim so there is no duplicated chrome (D-J4).

---

## 1. Scholar dashboard

```
/dashboard                 Overview
├── /profile               Edit profile (same step components as onboarding, reused)
├── /requests              Enquiries inbox  → /requests/[id]
├── /messages              Conversations    → /messages/[id]
├── /reviews               Received reviews + reply
├── /availability          Weekly rules + date exceptions
├── /documents             Sanad documents + verification status
├── /notifications
└── /settings              Account, notification prefs, danger zone
```

### Overview — information hierarchy

The overview answers, in order: _Am I visible? Am I trusted? Is anything waiting on me? Is it working?_

1. **Profile strength** — weighted `completion_score` with **one** next-best action (not a checklist of
   nine). A single 12%-value action converts; a wall of tasks doesn't.
2. **Sanad status** — `not started → submitted → under review → verified / needs info`.
3. **Action queue** — new requests, unanswered messages, reviews awaiting reply.
4. **Performance** — profile views, enquiries, response rate, rating. 30-day sparkline.
5. **Listing toggle** — always reachable, one click, no confirmation dialog for unlisting (TS-7);
   confirmation only for _re_-listing an incomplete profile.

Empty state (day 1): "You're not visible yet — 3 steps to your first enquiry", each a direct link.

### Completion score (weighted, transparent)

| Field group                  | Weight |
| ---------------------------- | ------ |
| Photo                        | 10     |
| Headline + bio ≥200 chars    | 15     |
| ≥1 title                     | 10     |
| ≥1 institution with years    | 10     |
| ≥1 language                  | 5      |
| ≥1 service with rate         | 15     |
| City + mode (online/offline) | 10     |
| Availability ≥1 rule         | 10     |
| ≥1 document uploaded         | 10     |
| Video intro                  | 5      |

Publishing unlocks at 60. The score is shown with its breakdown — an opaque percentage is a dark pattern;
scholars deserve to know exactly what moves it.

### Requests inbox

```
Tabs:  New (3) · Awaiting reply · Confirmed · Completed · Declined/Cancelled
Row:   service · seeker city · dates · budget · age  [ ⏱ 13 days left to reply ]
       └ contact details hidden until accepted (TS-1)
Detail: full message · seeker's booking history count · [Accept] [Decline] [Ask a question]
        → on Accept: contact panel unlocks inline, conversation opens, terms form appears
```

Response-time pressure is shown as remaining time, never as a red shaming badge. The metric it feeds
(`response_rate`) is disclosed on the profile, so scholars are told exactly what is being measured.

**What the countdown counts down to.** The remaining time is measured to `bookings.expires_at`, which
defaults to `created_at + 14 days` (docs/04 §7) and is enforced by `expire_stale_bookings()`
(migration 0020, run by the daily maintenance cron): an enquiry still `pending` after it is moved to
`expired` and the seeker is told. So a fresh enquiry reads "13 days left to reply", not "46h". The
48-hour figure is the PRD's _target_ (enquiry → accepted within 48h, docs/01) and the trigger for the
scholar nudge described in docs/03 UF-1 — a goal, not a deadline, and the row must never show a
deadline the system does not enforce.

**The unanswered-enquiry reminders** (migration 0045, run by the same maintenance cron, after
`expire_stale_bookings()` so an enquiry past its window is told it expired rather than reminded about):

| when an enquiry is still `pending`… | who is told                                                         | how                                 |
| ----------------------------------- | ------------------------------------------------------------------- | ----------------------------------- |
| 48h after it was sent               | the scholar: "An enquiry is waiting for your reply", naming service | in-app + email via the outbox       |
| 72h after it was sent               | the seeker: still waiting, plus up to three other scholars by name  | in-app + email, linking to the list |

Each is sent **at most once per booking**, however often or concurrently the cron runs — the marker
is a `(booking_id, kind)` primary key claimed before the notification is written, in the same
transaction (docs/04 §22). Email follows the notification through the outbox trigger, so the
recipient's email preference, suspension and erasure are honoured exactly as for every other
notification. The cron is daily (02:00), so in practice the 48h reminder lands between 48 and 72
hours and the 72h message between 72 and 96.

**Contact panel copy follows the booking's state.** Before acceptance it says details are hidden
"until you accept" (scholar) or "until they accept" (seeker); on a declined, expired or cancelled
enquiry it says no details were exchanged and why — never an invitation to accept something that can
no longer be accepted (`features/booking/contact-copy.ts`, walked for every status by
`tests/unit/booking-contact-copy.test.ts`). The decline reason renders as the label the scholar chose
("Outside the area I cover"), not the stored code.

### Availability

Weekly grid (7 × time-of-day) with drag-to-select, plus a date-exception list for travel and Ramadan.
Timezone is explicit on every row — the platform is cross-border by design and an implicit timezone is a
booking bug waiting to happen.

### Documents

Upload → private bucket → status chip per document (`uploaded · in review · accepted · rejected+reason`).
Submitting for verification requires ≥1 credential document; the DB `exclude` constraint prevents a
second open request, and the UI reflects that state rather than letting the user hit an error.

---

## 2. Seeker dashboard

```
/dashboard                 My enquiries (default view for seekers)
├── /bookmarks             Saved scholars
├── /messages
├── /reviews               Reviews to write · reviews written
├── /saved-searches        With "notify me on new matches"
└── /settings
```

Deliberately thin. A seeker's centre of gravity is the public site, not a dashboard; over-building here
is a classic marketplace mistake. The one job that matters is **"what happened to my enquiry?"**, so
enquiry status with a plain-language timeline is the landing view.

**Saved searches** (`/dashboard/saved-searches`, migration 0048). Any filtered search on `/scholars`
offers **Save search** in the results header; an empty result offers **Notify me when one joins**
instead (docs/03 UF-1). Both save the search with alerts on. It is stored canonically
(`features/search/saved-query.ts`) — resolved filters, the matched city by slug, no page or sort,
repeated values sorted — so `?city=Lucknow&title=hafiz` and `?title=hafiz&city=lucknow&sort=rating`
are one saved search, and the button on either reads "Search saved". The dashboard lists each with its
label, when it was saved and when it last alerted, a link back to the live results, an alerts switch
and Remove. Once a day `/api/cron/saved-searches` notifies the owner of matching scholars published
since the last alert (in-app, and by email unless they turned email off); see docs/12 §5.

`Reviews to write` is the retention hook — a completed booking with no review shows a persistent (but
dismissible) card.

**An enquiry that did not work out offers a next step** (docs/03 UF-1, UF-3). On a seeker's
**declined** or **expired** enquiry — and on one still **pending after 72 hours**, which is where the
72h message links — `/dashboard/requests/[id]#alternatives` shows up to three compact cards linking to
other scholars' profiles, plus a link to search pre-filtered to the same service. The scholar never
sees this section.

Who is suggested (`features/booking/alternatives.ts`, ordering in `alternatives-rank.ts`):

- **Same service**, through `search_scholars()` — the public read path, so the TS-2 child-safety gate
  and the TS-1 column list apply, and no new public read path exists.
- **Same city (in person) or online.** An online enquiry searches online scholars; an in-person one
  searches the city (the seeker's when recorded, otherwise the declining scholar's) and online.
- **Never** the scholar who declined, the seeker themself, or anyone the seeker has already asked for
  this service (pending, accepted, confirmed, in progress or declined).
- **Order:** verified (`document_verified` and above) first; then the city before online; then search
  order. The decline reason reshapes it — `out_of_area` puts online first (the city we know just
  proved too far), `rate` puts scholars whose starting rate fits the stated budget first. A reason
  only moves people; it never removes them. Maslak and madhhab are never inputs (PRD TS-4).

The decline notification uses the same function, so it states the real count ("We have suggested 3
other scholars…") and links straight to `#alternatives`; with none to suggest it says so and points at
search instead.

**Deciding on a request's applicants notifies once per net change.** Shortlist, "Not for us", Undo and
Reconsider each change the application's status, and each used to notify the scholar and queue an
email — a seeker thinking out loud sent three contradictory emails in a minute. Now
(`decideApplication`, `features/requests/actions.ts`): while the previous decision notification for
that application is **unread, under 10 minutes old, and its email has not left the outbox**, a new
decision revises it in place (title, body and the pending email); a decision that returns the
application to the state it was in before that notification deletes it, pending email included. Once
the scholar has read it, or the email has been sent, a change gets its own notification — they hold a
statement that is no longer true and are owed the correction. Re-asserting the current status sends
nothing.

**Undo on a shortlist returns the reply to `sent`, never to `declined`.** It used to send `declined`,
so taking back a click told the scholar "Not selected this time". Inside the window above, Undo simply
deletes the unread "You were shortlisted"; after it has been read, the correction is "No longer
shortlisted", not a rejection.

**Hiring from a reply is an enquiry** (ADR-004: a request becomes a booking through the door that
already exists). Every reply that is `sent` or `shortlisted` from a listed scholar carries **Send
enquiry**, which opens the scholar's profile at `#enquire` with the form pre-filled through the same
session draft it restores after sign-in (`shared/navigation/enquiry-draft.ts`): the service the request
asked for that the scholar offers, the request's mode, and a message quoting the request reference.
The seeker reviews and sends it; acceptance unlocks contact details in the normal way. "I found
someone" stays as it was — it closes the request, and does not by itself create a booking.

---

## 3. Admin console

```
/admin                     Analytics overview
├── /verification          Queue → /verification/[id]        ← highest-frequency screen
├── /scholars              All scholars, filter by status/level/city
├── /users                 All users, roles, suspension
├── /bookings              All bookings, funnel view
├── /reports               Moderation → /reports/[id]  (safeguarding partition = admin only)
├── /requests              The request board: search, take down / restore (reason recorded)
├── /testimonials          Curate homepage testimonials
├── /cities                Toggle active cities, add one, set coordinates
└── /audit                 Immutable audit log, filterable
```

All nine are built. `/scholars`, `/bookings`, `/testimonials` and `/audit` came in M9; `/cities` was
the last, and it needed a migration before it could exist at all (0038, `04-data-model.md` §18) —
`cities` had a public read policy and **no write policy**, so the table was service-role-only.

**`/cities` is the only console surface that writes to the public site.** Since M10 an active city is
a landing page, a `/[country]/[state]/[city]/[category]` subtree, and a place in the interlinking
mesh every other city page renders, so the copy on that page talks about pages rather than rows. Two
things are stated there because they are true and non-obvious: a new city gets its page immediately
but joins the **sitemap** only once a teacher is listed in it (`sitemap.ts` filters on
`scholarCount > 0`, deliberately — submitting empty pages teaches a crawler to expect thin content),
and a city is **deactivated, never deleted**. Five foreign keys are `on delete set null`, so a delete
would silently un-locate every scholar in the city; there is no DELETE policy and no DELETE grant, so
the product has no way to do it even by accident. Read is `is_staff()` and write is `is_admin()`, the
same split as `/testimonials`, and a moderator's write is refused by RLS rather than by the guard on
the page.

**The audit log is a read-only surface and is the only way to read `audit_log` at all.** The table
has no RLS policy and no grant for any client role — that is what makes it append-only — so the page
goes through `read_audit_log()`, a `security definer` reader granted to staff (migration 0037,
`04-data-model.md` §17). Three things are enforced there rather than in the page: the result type
cannot express `ip` or `user_agent`; every audit row about a **safeguarding report or contact
message** — its reporter, its resolver, its timing — is visible to `admin` only, the same partition as
the reports queue (by subject, and the legacy subject-less rows by action name, migration 0043); and
`before`/`after` payloads are redacted in the database, because `audit_log` is the one table
`erase_account()` deliberately does not touch.

**A teacher's History** (`/admin/scholars` → History, or Subject = "Teacher (whole history)") is the
whole trail: verification submissions and decisions, suspensions, document expiry and listing
changes, headed with the teacher's name. Those are filed under four different subjects, so the reader
treats `scholar` as "this teacher" rather than as a literal subject (`04-data-model.md` §17.1).
The **Action** box matches the start of any part of an action's name, case-insensitively, so `report`
finds both a report raised (`moderation.report`) and a report decided (`report.actioned`) — it used to
match a prefix of the whole name only, and the "See past decisions" link from an empty moderation
queue found nothing (§17.2).

**A console action shows its result in about a second, not seven.** Suspend/Restore on `/admin/users`,
a takedown on `/admin/requests` and the scholar's "Publish my profile" all end in a
`useResilientRefresh` watchdog; on these larger pages the refresh it guards stalls on nearly every
attempt (Next 16.2.12, ADR-005), and the watchdog used to wait a flat 6 s before reloading. It now
reloads 500 ms after the refresh payload has **arrived** — measured: 6.86 s → 1.33 s median on
`/admin/users`, 6.85 s → 1.32 s on the publish toggle (ADR-005, second amendment).

**Filter tabs and same-page filter links** in the console are `DocumentLink`
(`shared/navigation/document-link.tsx`), a plain anchor: a same-route, search-param-only `<Link>` into a
larger list was measured never committing on up to 10 of 10 clicks on Next 16.2.12 (ADR-005
amendment). A document load lands every time in ~0.3 s, and the search box beside each tab strip is
already a native GET form.

The scholar and engagement tables answer questions `/users` cannot: `/scholars` is about _listings_
(a draft stuck at 45%, a verified teacher who unlisted themselves), and `/bookings` is about the
demand funnel. Neither shows a contact detail — TS-1 releases those to the two parties on acceptance
and staff are not a party.

### Analytics overview

Two funnels side by side, because the marketplace fails when either stalls:

```
Supply:  signups → onboarding complete → published → verified → first enquiry received
Demand:  sessions → searches → profile views → enquiries → accepted → completed
```

Plus operational health: verification queue depth + oldest item age, median first-response time,
reports open, and a drift alert from the nightly aggregate reconciliation.

### Verification queue (the screen that determines platform trust)

Design constraints, in priority order:

1. **Everything on one screen.** Documents left, evidence and decision right. Tab-hopping is how mistakes
   are made under queue pressure.
2. **Signals surfaced, not hunted** — institution registry match, duplicate phone/photo across accounts,
   prior decisions on this user, account age.
3. **Reason codes, not free text.** `illegible · name mismatch · expired · unverifiable institution ·
suspected forgery`. Structured reasons let us measure rejection causes and improve upstream guidance.
4. **Keyboard-first**: `A` approve, `R` reject, `I` request info, `J/K` next/prev. A queue is a
   production line.
5. **Suspected forgery never auto-bans.** It flags for a second admin. One reviewer should not be able to
   destroy someone's livelihood on one look.
6. Every decision writes `audit_log`. Self-approval and linked-account approval are blocked in the RPC.

SLA: 48h target. Items are colour-coded at 24h / 48h / 72h. The dashboard shows queue depth so staffing
is a visible decision rather than a silent backlog.

### Moderation

Triage: dismiss · hide content · suspend (reason) · escalate to safeguarding. Each report card names
its subject — the teacher or account, the review's title and whose review it is, the enquiry reference
and its two parties, or an excerpt of the message and its sender — and links to where it can be looked
at (`features/moderation/queries.ts` `getOpenReports()`, read under the moderator's own session). A
dedicated `/reports/[id]` page is still to build. Suspension unlists the
profile and revokes every session in one transaction — see `09-auth-flow.md` §8 for why that is done
in SQL rather than through the auth admin API, which cannot revoke by user id. Hiding a review goes
through one implementation (`features/moderation/hide-review.ts`) whether it is reached from the
reviews list or from a report, so it cannot invalidate the public cache on one path and not the other —
and both hide and restore invalidate the profile itself (`scholar:<slug>`, `reviews:<id>`), not only
the `scholars` lists, through `lib/cache/scholar-tags.ts`; suspension does the same. A safeguarding
resolution is never copied into the review's `hidden_reason`, which moderators can read. Safeguarding items are invisible to
`moderator` — a deliberate partition, enforced by RLS (see `04-data-model.md` §9), not by hiding a nav link.

Hiding and restoring a review write **different** audit rows — `review.hide` and `review.restore`,
with `is_hidden` before and after and the reason — from `moderate_review()` in the same transaction as
the change (`04-data-model.md` §17.2). They used to be one payload-less `moderation.hideReview` row for
both directions.

**Requests are reportable and can be taken down** (migration 0046, `04-data-model.md` §15.7). A teacher
reports a request from its board page (`/dashboard/opportunities/[id]`) or from their own
applications (`/dashboard/applications`) — the only place they still see a request once it is paused,
filled or closed. The report card names the request by title and links to
`/admin/requests?q=<reference>`. Actioning it with "Take this request off the board" takes it down
through `moderate_request()`, with the moderator's note — or, without one, the report's category — as
the reason. `/admin/requests` takes a request down directly (a reason is required, and is recorded in
the audit row, never on the request, which its poster can read every column of) and restores it; the
**Taken down** tab lists what is down, and each row's History opens its audit trail. An admin's takedown
is reversed only by an admin.

What each side sees: teachers lose it from the board and the detail page (a 404, indistinguishable from
a closed request) and cannot reply; anyone who had replied keeps their reply, is told once that the
request is no longer available, and sees "No longer available" on it. The poster is told, in neutral
words and without the reason, that it was taken off the board; their dashboard says so, keeps their
replies and conversations, offers only "I found someone" and "Close" (publishing or pausing would
change nothing a teacher can see), and says how to contest it.

**Every report button says what it reports.** `ReportControl` names itself from its subject type —
"Report this enquiry", "Report this message", "Report this profile", "Report this review", "Report this
request" — with the visible word "Report" completed by real text in a `sr-only` span. The enquiry page
carries two report buttons, and both were named "Report".

---

## 4. Shared shell behaviour

- Sidebar collapses to icons ≥`lg`, becomes a bottom sheet on mobile.
- Command palette (`⌘K`): navigate, search scholars, jump to a booking by reference.
- Notification bell is realtime; the badge count comes from a partial index (`where read_at is null`).
  The realtime socket is authorised with the session token **before** the channel joins — a join sent
  as `anon` is refused by realtime's filter check and the bell silently stops updating. The bell
  adopts the server's list whenever the header re-renders, so "Mark all read" anywhere updates it
  without a reload.
- A thread is unread when its last message is newer than your read marker, and sending a message
  advances your own marker (migration 0042) — your own message never shows as new to you, in the
  inbox pill or the sidebar badge.
- Every table is URL-synced (sort, page, filters) so a support conversation can be a pasted link.
- Every destructive action requires typed confirmation and writes an audit row.
- Impersonation (P2) is read-only, banner-flagged in a colour that cannot be mistaken for normal chrome,
  and audited on entry and exit.
