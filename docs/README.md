# Noor — Planning Suite

A trusted platform connecting Hafiz, Qari, Alim, Mufti, Imam and Islamic teachers with the Muslim
community. **Sanad** is the name of the verification system inside the product.

Read in order. Later documents assume the decisions made in earlier ones.

| #   | Document                                               | What it settles                                                                            |
| --- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| 01  | [Product Requirements](./01-prd.md)                    | Problem, thesis, personas, trust & safeguarding requirements, quality bars, metrics, risks |
| 02  | [Feature List](./02-feature-list.md)                   | Every feature, prioritised P0–P3, mapped to a milestone                                    |
| 03  | [User Flows](./03-user-flows.md)                       | Seven flows as state transitions, including failure branches                               |
| 04  | [Data Model](./04-data-model.md)                       | Full Postgres schema, RLS policies, search RPC, triggers                                   |
| 05  | [Architecture](./05-architecture.md)                   | Layering, twelve key decisions, folder structure, caching, testing                         |
| 06  | [Design System](./06-design-system.md)                 | OKLCH tokens, typography, motion, Islamic primitives, wireframes                           |
| 07  | [Component Inventory](./07-component-inventory.md)     | Every component, server/client, with reuse rules                                           |
| 08  | [API Design](./08-api-design.md)                       | Server actions, queries, route handlers, rate limits, realtime                             |
| 09  | [Auth Flow](./09-auth-flow.md)                         | OTP + OAuth sequences, roles, middleware, threat model                                     |
| 10  | [Dashboard Flows](./10-dashboard-flows.md)             | Scholar, seeker and admin consoles                                                         |
| 11  | [Roadmap & Milestones](./11-roadmap-and-milestones.md) | M0–M8, ~13 weeks, with sequencing rationale                                                |

`docs/adr/` records decisions that supersede the original plan:

| ADR                                                | Decision                                                        |
| -------------------------------------------------- | --------------------------------------------------------------- |
| [001](./adr/001-next-16-adaptation.md)             | Next 16 adaptation — `proxy.ts`, Cache Components, `updateTag`  |
| [002](./adr/002-csp-without-nonces.md)             | A CSP without nonces, and the compensating control              |
| [003](./adr/003-suspense-hydration-production.md)  | **Withdrawn.** The "defect" was an unpainted browser tab.       |
| [004](./adr/004-requests-board.md)                 | Demand posts too: a request board beside the enquiry rail       |
| [005](./adr/005-resilient-client-navigation.md)    | Programmatic client navigation gets a deadline                  |
| [006](./adr/006-update-tag-prerender-staleness.md) | `updateTag` serves one stale response on a prerender            |
| [007](./adr/007-bold-islamic-identity.md)          | The ornament is turned up; restraint moves from alpha to zoning |
| [008](./adr/008-premium-surfaces-and-motion.md)    | Depth from surfaces, ornament as accent, CSS-first motion       |
| [009](./adr/009-layl-only.md)                      | One theme: Layl on every page, toggle removed                   |
| [010](./adr/010-honest-status-codes.md)            | Real 403/404: `authInterrupts`, refusals decided in the proxy   |
| [011](./adr/011-aladhan-on-connect-src.md)         | Live companion data; `api.aladhan.com` on `connect-src`         |

## The six decisions worth knowing before reading code

1. **Trust is the product.** Verification tiers, outcome-bound reviews and contact gating are P0
   requirements, not features — see PRD §5.
2. **Scholar titles are many-to-many.** A man is routinely Hafiz _and_ Qari _and_ Imam. Modelling this
   as one column would be factually wrong (Data Model §0.2).
3. **Authorisation roles are not religious titles.** `seeker/scholar/moderator/admin` govern access;
   Hafiz/Mufti/Qari are credentials (Data Model §0.3).
4. **The database is the security boundary.** RLS and constraints must reject anything the action layer
   would reject (Architecture §5).
5. **Maslak and madhhab are filters, never rankings.** Noor takes no sectarian position, and a pgTAP test
   asserts the ranking expression cannot reference them (PRD TS-4).
6. **Demand travels both ways.** Seekers search the directory _and_ post requests that scholars reply
   to. The two rails are separate tables on purpose (ADR-004) — a scholar-less `booking` would have
   made every invariant in the trust rail conditional.
