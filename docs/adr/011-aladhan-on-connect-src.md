# ADR-011 — Live companion data: AlAdhan from the browser, the Qur'an API from the server

**Status:** accepted (2026-10-18) · **Amends:** ADR-002 (one origin added to `connect-src`),
`docs/02-feature-list.md` K1/K2/K4 · **Builds on:** ADR-001, ADR-002

## Context

The home page's companion section computed everything locally: prayer times with `adhan`, the Hijri
date and Ramadan countdown with `Intl`'s `islamic-umalqura`, and the āyah from a curated list of six.
The product owner asked for live data — daily prayer times from AlAdhan, an authentic āyah of the day
from a Qur'an API — and for the Hijri date to reflect Indian practice, where the month usually begins
on local sighting, typically a day behind Umm al-Qura.

The two APIs differ in the one way that decides where the request is made.

- **The āyah** is the same for every visitor on an India calendar day. It has no per-user input, so
  it is fetched **on the server**, inside a `'use cache'` function keyed by the India date
  (`features/islamic/verse/queries.ts`). The browser never contacts AlQuran Cloud, and the CSP is
  unchanged by it.
- **Prayer times** depend on the visitor's city, calculation method and madhab — choices that live in
  the browser's localStorage (`noor:prayer-settings`), never on the server. Fetching them on the
  server would mean either a dynamic route per visitor (undoing Cache Components, ADR-001) or sending
  the settings to our own server only to proxy them to AlAdhan. So the widget fetches **from the
  browser**, which `connect-src` currently forbids.

## Decision

1. Add **exactly `https://api.aladhan.com`** to `connect-src` in `src/lib/security/csp.ts`. Not
   `*.aladhan.com`, not `https:`, and on no other directive. `tests/unit/csp.test.ts` pins the full
   `connect-src` value, asserts the origin appears on no other directive, and asserts the widget's
   own `ALADHAN_ORIGIN` constant equals the CSP's (two constants, because `lib/` may not import
   `features/`).
2. The request carries nothing of ours: `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, no
   key (AlAdhan needs none — no secret is added to the environment). What it does disclose is a
   city's coordinates, a method and a madhab: public, coarse (a city centre, not the visitor), and the
   same information the widget already showed on screen.
3. The response is treated as untrusted. `features/islamic/prayer/aladhan.ts` validates it with Zod
   and then against the request: the echoed Gregorian date, method id, school and time zone must
   match (AlAdhan answers an impossible date like `31-02-2026` with another day's timings and HTTP
   200 — measured), and the six times must run in order. Rendered values are `HH:MM` strings React
   escapes; nothing from the response reaches `dangerouslySetInnerHTML` or a URL.
4. **Every failure falls back to `adhan` on the device** — timeout (`AbortController`, 6 s), network
   error, HTTP error, malformed or mismatched body, a blocked origin, or a method without an AlAdhan
   id. The widget is always complete, and a one-line source note says which it is: "Times from
   AlAdhan" or "Calculated on this device". The masjid disclaimer stays.
5. Each validated day is cached in localStorage under date, coordinates, method and school, re-checked
   against the schema on read, and earlier days are pruned on write. Requests are deduplicated across
   every reader on the page.

### Method ids

Verified against `GET https://api.aladhan.com/v1/methods` (2026-10-18), matching each id's published
angles to the angles `adhan` uses for the same convention:

| `adhan` method        | AlAdhan id | Fajr / Isha   |
| --------------------- | ---------- | ------------- |
| Karachi               | 1          | 18 / 18       |
| NorthAmerica (ISNA)   | 2          | 15 / 15       |
| MuslimWorldLeague     | 3          | 18 / 17       |
| UmmAlQura             | 4          | 18.5 / 90 min |
| Egyptian              | 5          | 19.5 / 17.5   |
| Tehran                | 7          | 17.7 / 14     |
| Kuwait                | 9          | 18 / 17.5     |
| Qatar                 | 10         | 18 / 90 min   |
| Singapore             | 11         | 20 / 18       |
| Turkey (Diyanet)      | 13         | 18 / 17       |
| MoonsightingCommittee | 15         | seasonal      |
| Dubai                 | 16         | 18.2 / 18.2   |

All twelve map. The table type allows `null` so that a future method without an equivalent
calculates locally instead of sending a wrong id. `school`: 0 = Shafi‘i ("STANDARD"), 1 = Hanafi.

### The Hijri date

- One adjustment, −2…+2 days, **default −1** (`DEFAULT_HIJRI_ADJUSTMENT` in
  `features/islamic/hijri.ts`). The footer, which is cached and has no per-user state, always uses the
  default; the companion date and the Ramadan countdown use the visitor's choice from the widget's
  "Adjust" panel, persisted with the other prayer settings.
- AlAdhan is asked for `calendarMethod=UAQ` — the same Umm al-Qura calendar `Intl` computes — and its
  `date.hijri` **anchors** ours: the offset at which `Intl` reproduces AlAdhan's date (almost always 0) plus the visitor's adjustment is the one shift both the date and the countdown read the calendar
  at, so they cannot disagree. AlAdhan's own `adjustment` parameter is not used: it is ignored for
  every calendar except `MATHEMATICAL` (measured), so the adjustment is applied once, on our side.
- Hydration: the companion date first renders exactly the server's text (computed with the default),
  because `useNow` and the settings store both report server snapshots during hydration. It changes
  only afterwards, and with the default adjustment on the same day it does not change at all.
- The copy says what it is: "Umm al-Qura, 1 day earlier for India. Local moon sighting may differ."

### The āyah

AlQuran Cloud, Uthmani text with the Saheeh International translation, credited under the reference
("Qur'an — Sūrah Hud 11:77" / "Translation: Saheeh International"). The āyah number is a stride
through 1…6236 from the India date — coprime with 6236, so every āyah comes round once before any
repeats — with two further candidates for a day whose first āyah is too long (or a lone disjoined-
letter āyah, too short) to set well in the card. The basmalah AlQuran Cloud prefixes to each sūrah's
first āyah is removed; it is not part of that āyah. A successful day is cached for `days`; any
failure caches the **curated, referenced list** for `minutes` so an outage is retried. Nothing
unsourced is ever shown (docs/06 §1.6).

## Consequences

- `connect-src` names one more origin. A script-injection bug could now also send data to
  `api.aladhan.com` — a public, read-only API we do not control. That is a strictly smaller
  exfiltration surface than any wildcard, and it does not touch `script-src`, `frame-src` or
  `img-src`. If AlAdhan were ever compromised, the worst it can do through this path is return bad
  timings, which the parser bounds to six ordered `HH:MM` values for the requested day — or fail, and
  the device calculates.
- The widget now has a loading state (sized skeleton, up to 6 s on a cold cache) where it previously
  had none. Subsequent loads for the same day and settings are served from localStorage.
- Removing the integration is a revert of the widget's data source and this one CSP entry; the local
  calculation path is still the complete fallback and is unit-tested on its own.
