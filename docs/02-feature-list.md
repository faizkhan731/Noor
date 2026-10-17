# Noor — Complete Feature List

Legend — **P0** launch-blocking · **P1** launch+30d · **P2** launch+90d · **P3** architected, deferred.
`M#` = milestone from `11-roadmap-and-milestones.md`.

---

## A. Foundation & platform

| ID  | Feature                                                                                              | Pri | M   |
| --- | ---------------------------------------------------------------------------------------------------- | --- | --- |
| A1  | Next.js 15 App Router + React 19 + TS strict baseline                                                | P0  | M0  |
| A2  | Tailwind v4 `@theme` design tokens (OKLCH), light + Layl dark theme                                  | P0  | M0  |
| A3  | shadcn/ui installed and re-skinned to Noor tokens (not stock)                                        | P0  | M0  |
| A4  | Islamic visual primitives: `<Arch>`, `<GeometricPattern>`, `<Muqarnas>` divider, gold hairline rules | P0  | M0  |
| A5  | Typography system — Fraunces display, Geist UI, Amiri (Quranic), IBM Plex Sans Arabic                | P0  | M0  |
| A6  | Motion system: variants library, `useReducedMotion` guard on every animation                         | P0  | M0  |
| A7  | Supabase local dev stack + migrations + generated types in CI                                        | P0  | M0  |
| A8  | Logical CSS properties everywhere (`ps-*`/`pe-*`) so RTL is free later                               | P0  | M0  |
| A9  | Error boundaries, `not-found`, `loading` skeletons per route segment                                 | P0  | M1  |
| A10 | Structured logging + Sentry, PII scrubbing                                                           | P1  | M6  |
| A11 | Analytics events (typed emitter, no free-form strings)                                               | P1  | M6  |

## B. Design & interaction

| ID  | Feature                                                                                          | Pri | M   |
| --- | ------------------------------------------------------------------------------------------------ | --- | --- |
| B1  | Glassmorphic sticky header that solidifies on scroll                                             | P0  | M1  |
| B2  | Scroll-reveal primitive (`<Reveal>`) — IntersectionObserver, one implementation, used everywhere | P0  | M1  |
| B3  | Animated statistics counters (count-up on first view only)                                       | P0  | M1  |
| B4  | Page transitions via `<AnimatePresence>` in template.tsx                                         | P1  | M1  |
| B5  | Loading skeletons matched 1:1 to real card geometry (no generic grey blobs)                      | P0  | M2  |
| B6  | Micro-interactions: card lift, magnetic CTA, arch-sweep hover on scholar cards                   | P1  | M2  |
| B7  | Dark mode ("Layl") — deep emerald-black, never neutral grey, no pure `#000`                      | P1  | M6  |
| B8  | Empty states with an illustrated arch motif and a next action                                    | P1  | M2  |
| B9  | Toast/sonner system themed to tokens                                                             | P0  | M1  |

## C. Public discovery

| ID  | Feature                                                                                                                                                            | Pri | M   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --- | --- |
| C1  | Home hero: arch-framed composition, gradient mesh, floating geometry                                                                                               | P0  | M1  |
| C2  | Hero search: category + city/state combobox with async city search                                                                                                 | P0  | M1  |
| C3  | Primary CTAs — Find a Hafiz / Become a Scholar / Browse Teachers                                                                                                   | P0  | M1  |
| C4  | Trust strip: verified count, cities, services, live-ish counters                                                                                                   | P0  | M1  |
| C5  | Featured scholars carousel                                                                                                                                         | P0  | M1  |
| C6  | How it works — 3-step, per-audience tabs (seeker / scholar)                                                                                                        | P0  | M1  |
| C7  | Popular cities grid → SEO landing pages                                                                                                                            | P0  | M1  |
| C8  | Testimonials (admin-curated, never scraped from reviews without consent)                                                                                           | P1  | M1  |
| C9  | FAQ accordion with `FAQPage` JSON-LD                                                                                                                               | P0  | M1  |
| C10 | Newsletter capture (double opt-in)                                                                                                                                 | P1  | M6  |
| C11 | Contact form with rate limit + honeypot + Turnstile                                                                                                                | P0  | M1  |
| C12 | Browse/search results: server-rendered, URL-as-state, no client fetch library                                                                                      | P0  | M2  |
| C13 | Filters: city, state, country, category, service, language, experience, qualification, online/offline, verified, salary range, availability, rating, gender-taught | P0  | M2  |
| C14 | Sort: relevance, rating, experience, recently active, salary                                                                                                       | P0  | M2  |
| C15 | Map view of results                                                                                                                                                | P3  | —   |
| C16 | Programmatic SEO pages `/[country]/[state]/[city]/[category]`                                                                                                      | P0  | M2  |
| C17 | Popular searches / related-city interlinking block                                                                                                                 | P1  | M2  |
| C18 | Public scholar profile: hero, credentials, services, availability, reviews, similar scholars                                                                       | P0  | M2  |
| C19 | Video introduction player (lazy facade, no third-party iframe on first paint)                                                                                      | P1  | M2  |
| C20 | Share sheet + dynamic OG image per scholar (`opengraph-image.tsx`)                                                                                                 | P1  | M2  |

## D. Identity & accounts

| ID  | Feature                                                                              | Pri | M   |
| --- | ------------------------------------------------------------------------------------ | --- | --- |
| D1  | Email OTP (6-digit code, not magic link — survives in-app browsers)                  | P0  | M3  |
| D2  | Google OAuth (PKCE, server-side code exchange)                                       | P0  | M3  |
| D3  | Phone OTP — provider-abstracted, feature-flagged off                                 | P3  | —   |
| D4  | Post-auth role selection: "I'm looking for a scholar" / "I am a scholar"             | P0  | M3  |
| D5  | JWT custom claim `user_role` via access-token hook (keeps RLS non-recursive)         | P0  | M3  |
| D6  | Middleware session refresh + route protection by role                                | P0  | M3  |
| D7  | Account settings: profile, email, avatar, locale, notification prefs, delete account | P1  | M6  |
| D8  | Session list / revoke other devices                                                  | P2  | M6  |

## E. Scholar onboarding & profile

| ID  | Feature                                                                                                  | Pri | M   |
| --- | -------------------------------------------------------------------------------------------------------- | --- | --- |
| E1  | Multi-step wizard with resumable draft (server-persisted, phone-friendly)                                | P0  | M4  |
| E2  | Step: identity — name, gender, DOB, photo (crop + compress client-side)                                  | P0  | M4  |
| E3  | Step: credentials — titles (multi-select: Hafiz/Qari/Alim/Mufti/Imam/Teacher), institutions, sanad years | P0  | M4  |
| E4  | Step: expertise — languages + proficiency, specialisations, maslak & madhhab (optional)                  | P0  | M4  |
| E5  | Step: services — pick services, pricing model, teaches-gender, involves-minors flags                     | P0  | M4  |
| E6  | Step: location & mobility — city, relocation willingness, online/offline, travel radius                  | P0  | M4  |
| E7  | Step: availability — weekly recurring rules + timezone                                                   | P0  | M4  |
| E8  | Step: documents — certificate upload to private bucket                                                   | P0  | M4  |
| E9  | Step: bio + video intro                                                                                  | P0  | M4  |
| E10 | Profile completion meter with weighted scoring and next-best-action nudge                                | P0  | M4  |
| E11 | Publish/unlist toggle (instant, self-serve)                                                              | P0  | M4  |
| E12 | Public preview ("view as visitor")                                                                       | P1  | M4  |
| E13 | PDF résumé export (server-rendered, Islamic letterhead)                                                  | P2  | M7  |
| E14 | References from masjid/madrasa contacts                                                                  | P3  | —   |

## F. Verification (Sanad)

| ID  | Feature                                                                                                     | Pri | M   |
| --- | ----------------------------------------------------------------------------------------------------------- | --- | --- |
| F1  | Verification levels: `unverified → email_verified → id_verified → document_verified → institution_endorsed` | P0  | M5  |
| F2  | Submission flow with per-document type + expiry capture                                                     | P0  | M5  |
| F3  | Admin review workspace: document viewer, checklist, approve/reject with reason codes                        | P0  | M5  |
| F4  | Immutable decision audit trail (who, when, what evidence)                                                   | P0  | M5  |
| F5  | Badge component with honest, dated tooltip                                                                  | P0  | M5  |
| F6  | Re-verification on document expiry (scheduled job)                                                          | P2  | M7  |
| F7  | Institution registry + endorsement handshake                                                                | P3  | —   |

## G. Booking & engagement

| ID  | Feature                                                                                                         | Pri | M   |
| --- | --------------------------------------------------------------------------------------------------------------- | --- | --- |
| G1  | Enquiry composer: service, mode, dates, budget, message                                                         | P0  | M5  |
| G2  | Booking state machine `pending → accepted/declined → confirmed → in_progress → completed / cancelled / no_show` | P0  | M5  |
| G3  | Contact reveal gated on `accepted` (TS-1)                                                                       | P0  | M5  |
| G4  | Request-callback shortcut                                                                                       | P1  | M5  |
| G5  | Booking detail timeline with `booking_events` audit                                                             | P0  | M5  |
| G6  | Availability-aware slot picking for online classes                                                              | P1  | M5  |
| G7  | Cancellation with reason + counter-metric capture                                                               | P1  | M5  |
| G8  | Recurring engagement (Tarawih season, monthly Imamat)                                                           | P2  | M7  |
| G9  | Calendar (.ics) export                                                                                          | P2  | M7  |

## H. Reviews

| ID  | Feature                                                                                | Pri | M   |
| --- | -------------------------------------------------------------------------------------- | --- | --- |
| H1  | Review only on `completed` booking, one per booking (DB-enforced unique)               | P0  | M6  |
| H2  | Multi-dimension rating: knowledge, punctuality, communication, conduct                 | P1  | M6  |
| H3  | Scholar right-of-reply (one, public)                                                   | P1  | M6  |
| H4  | Trigger-maintained `rating_avg` / `rating_count` for cheap sorting                     | P0  | M6  |
| H5  | Report → moderation queue → hide/uphold                                                | P0  | M6  |
| H6  | `AggregateRating` JSON-LD (only above a review-count floor, to avoid misleading stars) | P1  | M6  |

## I. Messaging & notifications

| ID  | Feature                                                                 | Pri | M   |
| --- | ----------------------------------------------------------------------- | --- | --- |
| I1  | Conversations scoped to a booking; realtime via Supabase Realtime       | P1  | M6  |
| I2  | Read receipts, typing indicator, unread badge                           | P2  | M6  |
| I3  | Contact-detail redaction in message bodies pre-acceptance               | P1  | M6  |
| I4  | In-app notification centre (realtime)                                   | P1  | M6  |
| I5  | Transactional email via React Email + Resend (Islamic-styled templates) | P1  | M6  |
| I6  | Per-channel notification preferences                                    | P2  | M6  |
| I7  | Web push                                                                | P3  | —   |

## J. Dashboards

| ID  | Feature                                                                                                   | Pri | M     |
| --- | --------------------------------------------------------------------------------------------------------- | --- | ----- |
| J1  | Scholar: overview, completion meter, requests inbox, messages, reviews, availability, documents, settings | P0  | M4–M6 |
| J2  | Seeker: my enquiries, bookmarks, reviews to write                                                         | P0  | M5    |
| J3  | Admin: verification queue, users, scholars, bookings, reports, testimonials, analytics, audit log         | P0  | M5    |
| J4  | Role-aware nav shell, single layout, no duplicated chrome                                                 | P0  | M4    |
| J5  | Admin impersonation (read-only, audited)                                                                  | P2  | M7    |

## K. Islamic utilities

| ID  | Feature                                                                                                                                                         | Pri | M   |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- | --- |
| K1  | Hijri date: Umm al-Qura (`Intl`, anchored by AlAdhan's UAQ date), India adjustment −1 default, user −2…+2 (ADR-011)                                             | P2  | M7  |
| K2  | Prayer-time widget with **user-selectable calculation method** + Hanafi/Shafi'i Asr — AlAdhan API from the browser, `adhan` on-device fallback (ADR-011)        | P2  | M7  |
| K3  | Ramadan countdown                                                                                                                                               | P2  | M7  |
| K4  | Āyah of the day from AlQuran Cloud (Uthmani + Saheeh International, referenced, server-cached); curated sourced list as fallback — never unattributed (ADR-011) | P2  | M7  |
| K5  | Qibla direction                                                                                                                                                 | P3  | —   |

## L. Cross-cutting

| ID  | Feature                                                                                      | Pri | M   |
| --- | -------------------------------------------------------------------------------------------- | --- | --- |
| L1  | RLS on every table, deny-by-default, coverage test                                           | P0  | M3  |
| L2  | Zod-validated server actions via one `createAction` wrapper                                  | P0  | M3  |
| L3  | Rate limiting (Postgres-backed default, Upstash-pluggable)                                   | P0  | M3  |
| L4  | Turnstile on public write endpoints                                                          | P0  | M3  |
| L5  | Sitemap index (split, streamed) + robots + canonicals                                        | P0  | M2  |
| L6  | JSON-LD: `Person`, `Service`, `AggregateRating`, `BreadcrumbList`, `FAQPage`, `Organization` | P0  | M2  |
| L7  | Dynamic OG images at the edge                                                                | P1  | M2  |
| L8  | ISR + tag-based revalidation on profile mutation                                             | P0  | M2  |
| L9  | axe + Lighthouse CI budgets                                                                  | P0  | M0  |
| L10 | Playwright E2E on the five critical journeys                                                 | P0  | M6  |
| L11 | Seed script: countries/states/cities/services/languages + demo scholars                      | P0  | M0  |
| L12 | i18n scaffolding + RTL (en now, ur/ar later)                                                 | P3  | —   |
