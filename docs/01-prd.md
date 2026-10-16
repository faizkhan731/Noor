# Noor — Product Requirements Document

**Version** 1.0 · **Status** Approved for build · **Owner** Product Architecture

---

## 1. Problem

Finding a qualified, trustworthy Hafiz, Imam, Mufti, Qari or Quran teacher is currently done through
WhatsApp forwards, masjid noticeboards, and word-of-mouth in local biradari networks. The consequences
are concrete:

| Pain                                                | Who feels it               | Today's workaround                 |
| --------------------------------------------------- | -------------------------- | ---------------------------------- |
| No way to verify claimed credentials                | Masjid committees, parents | Trusting a phone call to a madrasa |
| Ramadan Tarawih staffing panic (2-week window)      | Masjid committees          | Frantic group messages in Sha'ban  |
| No female Quran teachers discoverable for daughters | Families                   | Asking around; often giving up     |
| Qualified rural scholars invisible to hiring cities | Scholars                   | Migration on spec, unpaid          |
| Salary opacity → exploitation                       | Scholars                   | Accepting whatever is offered      |
| No recourse after a bad hire                        | Both sides                 | None                               |

The market has directories. It does not have a **trust layer**.

## 2. Product thesis

> Noor is not a directory. Noor is a **verification and booking rail** for Islamic religious services.

Everything in the product ladders up to one question a visitor is silently asking:
_"Can I trust this person with my masjid / my child / my nikah?"_

Three mechanisms answer it, in order of strength:

1. **Sanad Verification** — documents reviewed by a human admin against the issuing institution.
2. **Outcome-bound reviews** — a review can only exist attached to a booking the platform saw complete.
3. **Transparency by default** — maslak, madhhab, gender-teaching policy and salary expectation are
   stated up front, never inferred, never used to rank.

## 3. Goals & non-goals

### Goals (v1)

- G1 — A visitor can find a relevant, verified scholar in their city in under 60 seconds, without an account.
- G2 — A scholar can build a complete, credible profile in under 15 minutes on a phone, in one sitting.
- G3 — A masjid committee can take a scholar from discovery → contact → confirmed engagement without leaving Noor.
- G4 — An admin can adjudicate a verification request with all evidence on one screen in under 3 minutes.
- G5 — Every scholar profile is an indexable, fast, structured-data-rich SEO landing page.

### Explicit non-goals (v1)

- **Not** taking payment custody / escrow. Money is settled off-platform; we record the agreed figure only.
  (Payment rails invite regulatory scope — KYC, refunds, disputes — that we cannot staff at launch.)
- **Not** issuing religious authority. Noor verifies _documents and identity_. It never certifies that
  someone is qualified to give fatwa, and copy must never imply it.
- **Not** ranking by maslak, madhhab or sect. These are **filters the user chooses**, never inputs to ordering.
- **Not** a fatwa/Q&A service, a Quran-reading app, or a donation platform.

## 4. Users & jobs-to-be-done

| Persona                                                   | JTBD                                                                                        | Success signal                                |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------- |
| **Aisha, 34, parent** (mobile, low patience)              | "Find a female Quran teacher for my 8-year-old daughter, online, evenings, Urdu or English" | Sends first enquiry ≤3 min from landing       |
| **Masjid Committee Secretary, 52** (desktop, high stakes) | "Hire a Hafiz for Tarawih in Ramadan; must be verified and have references"                 | Shortlists ≥3, books 1                        |
| **Hafiz Bilal, 24** (mobile-only, rural, patchy data)     | "Be findable by cities that pay, without a broker taking a cut"                             | Profile ≥80% complete, first enquiry <14 days |
| **Mufti Sahab, 45** (part-time, reputation-sensitive)     | "Offer nikah + counselling without appearing to advertise myself cheaply"                   | Controls visibility; verified badge           |
| **Admin / Moderator** (internal)                          | "Clear the verification queue without letting a fake through"                               | <3 min per decision, 0 false approvals        |

## 5. Trust, safety & compliance requirements

These are **P0 requirements, not bonus features.** The product touches minors, religious authority, and
household access — a directory that ignores this is negligent.

- **TS-1 Contact gating.** Phone/email of a scholar is never rendered in public HTML or JSON. Contact is
  brokered through Noor until a booking is `accepted`. Prevents scraping and cold-call harassment.
- **TS-2 Minor safeguarding.** Any scholar offering **Home Tuition** or a service flagged
  `involves_minors` must reach `verification_level = document_verified` before that service is listed.
  Home-tuition listings carry a standing safeguarding notice.
- **TS-3 Gender policy is first-class.** `teaches_gender` ∈ {male, female, both} is a required field for
  teaching services and a headline filter. This is a genuine access requirement for this audience, not an
  edge case; it is stated by the scholar, never inferred from their own gender.
- **TS-4 Maslak neutrality.** `maslak` and `fiqh_madhhab` are self-declared, optional, filterable, and
  **excluded from every ranking function**. Noor takes no position. Enforced in `search_scholars()` by
  keeping these columns out of the ranking expression, and asserted by a test.
- **TS-5 Reporting.** Every profile, review and message has a report affordance routed to moderation.
  Blocking is mutual and immediate.
- **TS-6 Document privacy.** Certificates and ID scans live in a **private** Storage bucket, reachable only
  by the owner and `moderator|admin`, always via short-lived signed URLs. Never public, never in a CDN cache.
- **TS-7 Right to disappear.** A scholar can unlist instantly (one toggle, no admin approval) and request
  full erasure. Unlisting must purge them from ISR caches and the sitemap within one revalidation cycle.
- **TS-8 Honest badges.** The verified badge tooltip states exactly what was checked
  ("Institution certificate reviewed by Noor on 12 Mar 2026"), never a vague endorsement.

## 6. Functional scope — v1

| #   | Capability                                                       | Priority                        |
| --- | ---------------------------------------------------------------- | ------------------------------- |
| F1  | Public discovery: home, search, filters, city/category SEO pages | P0                              |
| F2  | Scholar public profile with structured data                      | P0                              |
| F3  | Auth: email OTP + Google; role-aware onboarding                  | P0                              |
| F4  | Scholar onboarding wizard + profile completion meter             | P0                              |
| F5  | Enquiry / booking request lifecycle                              | P0                              |
| F6  | Sanad verification: submission → admin queue → decision → badge  | P0                              |
| F7  | Scholar dashboard: requests, profile, documents, availability    | P0                              |
| F8  | Admin console: queue, users, bookings, reports, analytics        | P0                              |
| F9  | Outcome-bound reviews + rating aggregation                       | P1                              |
| F10 | Realtime messaging between matched parties                       | P1                              |
| F11 | Notifications: in-app + transactional email                      | P1                              |
| F12 | Bookmarks, saved searches                                        | P2                              |
| F13 | Islamic utilities: prayer widget, Hijri date, Ramadan countdown  | P2                              |
| F14 | PDF résumé export for scholars                                   | P2                              |
| F15 | Urdu / Arabic localisation + RTL                                 | P3 (architected for from day 1) |

## 7. Quality bars (non-negotiable, CI-enforced)

| Dimension     | Bar                                                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Performance   | LCP ≤ 2.0s and INP ≤ 200ms on **Moto G Power / Slow 4G**, not on a MacBook. Lighthouse ≥ 95 mobile on `/`, `/scholars`, `/scholars/[slug]`.            |
| Payload       | First-load JS ≤ 120 kB gzip on public routes. Search page ships zero client-side data-fetching library.                                                |
| Accessibility | WCAG 2.2 AA. Zero axe violations in CI on every public route. Full keyboard traversal of search + booking. Reduced-motion honoured by every animation. |
| Type safety   | `strict: true`, no `any` in `src/`, DB types generated from live schema and diffed in CI.                                                              |
| Security      | RLS enabled + deny-by-default on 100% of tables; verified by an automated policy-coverage test.                                                        |
| SEO           | Every public route emits metadata, OG image, canonical, and valid JSON-LD.                                                                             |

## 8. Success metrics

**North star:** _Confirmed engagements per month_ (bookings reaching `completed`).

| Layer                | Metric                                          | 90-day target |
| -------------------- | ----------------------------------------------- | ------------- |
| Acquisition          | Organic sessions on city×category pages         | 15k/mo        |
| Activation (scholar) | Signup → profile ≥80% complete                  | ≥55%          |
| Activation (seeker)  | Search → enquiry sent                           | ≥8%           |
| Trust                | Verified share of listed scholars               | ≥70%          |
| Marketplace          | Enquiry → accepted within 48h                   | ≥40%          |
| Retention            | Scholars active (login or response) in last 30d | ≥45%          |
| Integrity            | Reviews per completed booking                   | ≥35%          |

**Counter-metrics** (we fail if these move): reports per 1k profile views; median time-to-first-response;
share of enquiries never answered.

## 9. Key risks

| Risk                                         | Severity | Mitigation                                                                                                                                   |
| -------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Cold start — empty marketplace both sides    | Critical | Seed 3 launch cities depth-first (Hyderabad, Lucknow, Delhi) rather than national breadth. Manual concierge matching for first 100 bookings. |
| Fake credentials slip through                | Critical | Two-tier: automated document sanity + mandatory human review. Institution allow-list built over time. Public "report this profile".          |
| Verification queue becomes bottleneck        | High     | SLA dashboard, batch actions, provisional "documents submitted" state so scholars aren't blocked on us.                                      |
| Sectarian brigading / review bombing         | High     | Reviews bound to completed bookings only; maslak excluded from ranking; rate limits; moderation queue.                                       |
| Scholars bypass platform after first contact | Medium   | Accept it for v1 — value is trust + discovery, not rent extraction. Measure, don't fight.                                                    |
| Off-platform payment disputes                | Medium   | Explicit ToS: Noor records agreed terms, does not hold funds or arbitrate.                                                                   |

## 10. Open questions for stakeholder

1. Is a **paid tier** (featured placement) acceptable, given ads-adjacent optics on religious services?
   _Architectural provision made (`is_featured`, `featured_until`), commercial decision deferred._
2. Launch geography — India-first (states/cities seeded accordingly) or India + Gulf diaspora day one?
   _Schema is country-agnostic; seed data currently assumes India._
3. Do we require **two references** (masjid/madrasa contacts) for `document_verified`? Raises trust,
   lowers conversion. _Schema supports it (`scholar_references`); flag currently off._
