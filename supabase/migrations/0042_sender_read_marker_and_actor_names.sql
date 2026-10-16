-- ═════════════════════════════════════════════════════════════════════════════
-- 0042 · Your own message is never unread to you; a reply names who replied
--
-- 1. THE SENDER'S READ MARKER
--
-- "Unread" is `conversations.last_message_at > conversation_participants.last_read_at`,
-- read the same way by the inbox's "New" pill (`getInbox`) and the sidebar badge
-- (`getNavCounts`). Nothing advanced the *sender's* marker when they sent, so
-- every message you wrote flagged the thread as unread for you — the moment you
-- left the thread the badge said you had a message, and it was your own.
--
-- Fixed where the timestamp is born rather than by teaching two readers to
-- exclude their own messages: `touch_conversation()` already runs once per
-- insert, as `security definer`, and already writes `last_message_at` from
-- `new.created_at`. Writing the sender's `last_read_at` from the same value in
-- the same statement makes `last_message_at > last_read_at` false for the
-- sender by construction, and true for the other participant exactly as
-- before. It also holds for an insert that never touches the action layer (a
-- direct PostgREST call), which an action-side fix would not.
--
-- `greatest()` so the marker never moves backwards: a participant who has read
-- later than this message (clock skew between app and DB, or a backfilled row)
-- keeps their later marker.
--
-- 2. "SOMEONE HAS OFFERED TO HELP"
--
-- `on_application_created()` (0032) told the seeker "Someone has offered to help
-- with RQ-…". The seeker is entitled to the applicant's display name — 0032's own
-- `application_counterparty_names()` already gives it to them — and the email that
-- this notification queues (0025) is the one place a name matters most.
--
-- The trigger reads `display_name` / `full_name` and nothing else from
-- `profiles`. No phone, email, date of birth or address enters the notification
-- (PRD TS-1); the variable it reads into is a name and cannot hold anything else.
-- ═════════════════════════════════════════════════════════════════════════════

create or replace function public.touch_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations set last_message_at = new.created_at
   where id = new.conversation_id;

  -- The sender has, by definition, read what they just wrote.
  update public.conversation_participants
     set last_read_at = greatest(coalesce(last_read_at, new.created_at), new.created_at)
   where conversation_id = new.conversation_id
     and user_id = new.sender_id;

  return null;
end;
$$;

comment on function public.touch_conversation() is
  'After-insert on messages: advances conversations.last_message_at and the '
  'sender''s own last_read_at, so a message is never unread to its author. '
  'See migration 0042.';

-- Backfill: a participant whose conversation's newest message is their own has
-- read up to it. Only moves markers forward.
update public.conversation_participants cp
   set last_read_at = latest.created_at
  from (
    select distinct on (m.conversation_id)
           m.conversation_id, m.sender_id, m.created_at
      from public.messages m
     order by m.conversation_id, m.created_at desc, m.id desc
  ) latest
 where latest.conversation_id = cp.conversation_id
   and latest.sender_id = cp.user_id
   and (cp.last_read_at is null or cp.last_read_at < latest.created_at);

create or replace function public.on_application_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conversation uuid;
  v_seeker       uuid;
  v_reference    text;
  -- A name and nothing else. See the header: this is the only profiles read
  -- in this trigger and it cannot carry a contact column.
  v_name         text;
begin
  select r.seeker_id, r.reference into v_seeker, v_reference
    from public.requests r where r.id = new.request_id;

  select coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(p.full_name), ''))
    into v_name
    from public.profiles p
   where p.id = new.scholar_id
     and p.deleted_at is null;

  insert into public.conversations (application_id) values (new.id)
  returning id into v_conversation;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_conversation, v_seeker), (v_conversation, new.scholar_id);

  update public.requests
     set application_count = application_count + 1
   where id = new.request_id;

  insert into public.notifications (user_id, kind, title, body, url, data)
  values (
    v_seeker,
    'booking_request',
    'A scholar replied to your request',
    coalesce(v_name, 'A scholar') || ' has offered to help with '
      || coalesce(v_reference, 'your request') || '.',
    '/dashboard/my-requests/' || new.request_id::text,
    jsonb_build_object('requestId', new.request_id, 'applicationId', new.id)
  );

  return null;
end;
$$;
