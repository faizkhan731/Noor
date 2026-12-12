# ADR-014 — Video lessons: a link to an external room

Status: accepted

## Context

An accepted enquiry unlocked contact details and a message thread (ADR-004, PRD TS-1) but gave
the two people no place to actually hold a lesson. Teachers and students were left to move to
WhatsApp or Zoom on their own, and the enquiry flow felt unfinished: nothing said what comes
after "accepted".

## Decision

A **Join video lesson** button opens a Jitsi Meet room at `https://meet.jit.si/<room>` in a new
tab (`target="_blank" rel="noopener noreferrer"`). Nothing is embedded.

- **Room name**: `noor-` plus 24 hex characters of HMAC-SHA256(`noor-lesson:` + bookingId),
  keyed by a server-side secret (`RATE_LIMIT_SALT`, already required in production; a fixed
  fallback in development only). Stable per booking, unguessable, and the booking id never
  appears in the URL. Code: `src/lib/video/room.ts`.
- **Who gets the URL**: computed on the server in `src/features/booking/video.ts`, from a booking
  read through the caller's own Supabase client, so RLS decides participation, and only while the
  status is `accepted`, `confirmed` or `in_progress`. Never from client input.
- **Where it shows**: the booking card (both parties), the enquiry detail "What happens next"
  panel, and the message-thread header for booking conversations.
- **Provider is one constant**: `siteConfig.videoLessons.roomBaseUrl` in `src/config/site.ts`.

## Alternatives considered

- **Embedded iframe (Jitsi external API or `<iframe>`)**: rejected. It needs `frame-src` and
  `media`/`camera`/`microphone` permission changes to the CSP (ADR-002) and puts a third-party
  page inside our origin's visual trust boundary, which is a poor fit for a product that
  safeguards children's lessons.
- **Hosted provider SDK (Daily, LiveKit, Twilio)**: deferred. Real per-participant tokens,
  lobbies and recordings are better safeguarding, but add a vendor, a secret and a billing line.
  Revisit when volume or a safeguarding incident justifies it.
- **Teachers paste their own Zoom/Meet link**: needs a new column and a migration, and gives no
  consistency. Rejected for now.

## Consequences

- The link is a bearer secret: anyone who has it can join. The UI says so beside every button.
  There is no lobby or host control from Noor's side.
- meet.jit.si may ask the first person in to sign in as host, and its terms and availability are
  outside our control. Changing provider means changing `roomBaseUrl` (the new provider must accept
  an arbitrary room name in the path).
- Rotating `RATE_LIMIT_SALT` changes every room name. Acceptable: the link is always re-derived on
  page load.
- Attendance is not observed, so `no_show` stays a manual statement by either party.
