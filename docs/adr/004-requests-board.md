# ADR-004 — Demand posts too: a request board beside the enquiry rail

**Status:** accepted (M9)
**Amends:** `docs/03-user-flows.md` (adds UF-8), `docs/04-data-model.md` §15, `docs/10-dashboard-flows.md`

## Context

Every flow in the product moved in one direction. A seeker searched the directory, opened a profile,
and sent an enquiry, which became a `booking`. That is the Upwork half of the thesis and it works —
but it only works for a seeker who is willing to read profiles, and it does nothing for the far more
common thing a family actually does, which is to say what they need out loud and wait.

The stated product is "LinkedIn + Upwork for Islamic scholars". A marketplace with no way for demand
to post has no board, and without a board a scholar's only route to work is being found. That puts
the entire discovery burden on the side of the market least equipped to carry it: a parent who does
not know whether they want a Qari or a Hafiz, whether Noorani Qaida comes before Tajwid, or what any
of it should cost.

## Decision

Add a **request board**: `requests` + `request_services` + `request_applications`, with an anonymised
read path for scholars. Keep the enquiry rail exactly as it is.

### Why not reuse `bookings`

The obvious cheap version is to make `bookings.scholar_id` nullable and call a scholar-less booking a
"request". It was rejected.

`bookings` carries a nine-state machine (`enforce_booking_transition`), the contact-unlock timestamp
that PRD TS-1 rests on, review eligibility (`reviews_insert_completed_booking` re-checks the booking
is completed and owned by the author), the `response_rate` aggregate, and a dedupe index on
`(seeker_id, scholar_id, service_id, created_on)`. Every one of those is written on the assumption
that a booking has two parties.

Making the column nullable does not make those assumptions false — it makes them _conditional_, and
scatters the condition across a dozen places that must all remember it. The first one that forgets is
a hole in the mechanism the whole product's credibility rests on. A nullable foreign key is cheap to
write and expensive to be wrong about.

So: a request is a different noun. It has its own table and its own lifecycle, and it becomes a
booking through the door that already exists, when a seeker decides to hire. The trust rail keeps
exactly one entrance.

### The anonymisation is a return type, not a policy

`requests` holds `seeker_id`, and the seeker's `profiles` row holds their phone and address. A
scholar must see the request and none of that.

The tempting implementation is an RLS policy — "any authenticated scholar may read open requests" —
and it is wrong for the same reason the equivalent was wrong for `profiles` in migration 0029: it
grants the _row_, and the row has columns on it that someone will join to later. It would also expose
`seeker_id`, which is all anyone needs to correlate a family's requests across the board.

Instead, scholars read `browse_requests()` and `request_detail()`, `security definer` functions
returning a `request_card` composite that **has no column capable of holding contact information**.
The pgTAP test asserts the composite's column list matches no contact-bearing pattern, so a future
edit that adds one fails the build rather than shipping.

This is the third time this shape has been the right answer (`search_scholars`,
`scholar_public_profile`, `booking_counterparty_names`), and it is now the house pattern: _when one
party needs something about another party, return a type that cannot express the rest._

### Redaction on this rail is permanent

On a booking conversation, contact details unlock when the booking is accepted — both parties have
agreed, so redacting further would be theatre.

A request has no counterparty. It is broadcast to every scholar on the platform, and a pitch is a
stranger's first message. So `notes` and `pitch` are redacted unconditionally and stay that way, and
`enforce_message_redaction()` was rewritten to _state_ that rather than arrive at it by accident —
the 0017 version joined `bookings` unconditionally, found nothing for an application conversation,
and got the right answer for the wrong reason.

The way out is to hire, which creates a booking, which unlocks in the normal way.

## Consequences

**Good.** A scholar with a thin profile can now win work by writing a good reply, which is the
fairest thing this platform can do for someone whose credentials are real and whose SEO is not.
Seekers who would never have completed a search get matched. And the board gives us the first honest
measure of unmet demand: requests that expire with zero applications name exactly which city, which
service and which language we are short of.

**Costs.** A second inbox concept to keep coherent with the first — mitigated by one `getInbox()`
spanning both rails, because from the reader's side they are the same thing. A fan-out on every post,
capped at 40 recipients and asserted at that cap. And a new abuse surface: a fake request harvests
scholars' pitches. The mitigations are the rate limit (6 requests per day), the redaction, and the
fact that a pitch contains no contact details worth harvesting.

**Not done.** No payments, no escrow, no commission — `revenue` renders as a labelled zero on the
admin dashboard rather than being omitted, because a missing tile reads as a broken query.
