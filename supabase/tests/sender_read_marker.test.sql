-- ─────────────────────────────────────────────────────────────────────────────
-- Migration 0042
--
-- 1. A message is never unread to its own sender: `touch_conversation()` advances
--    the sender's `last_read_at` with `last_message_at`, so the inbox pill and
--    the sidebar badge (both `last_message_at > last_read_at`) stay quiet for the
--    author and light up for the other party.
-- 2. A reply to a request names the applicant, and only by name (PRD TS-1).
-- ─────────────────────────────────────────────────────────────────────────────
begin;
select plan(8);

-- Seeded seeker …301 (Fatima Sheikh) and scholar …101 (Hafiz Bilal Ahmed).
insert into public.bookings (seeker_id, scholar_id, service_id, mode, message)
select '33333333-3333-4333-8333-333333333301',
       '11111111-1111-4111-8111-111111111101',
       (select id from public.services where not involves_minors limit 1),
       'online',
       'sender read marker fixture';

create temporary table fx as
select c.id as conversation_id
  from public.conversations c
  join public.bookings b on b.id = c.booking_id
 where b.message = 'sender read marker fixture';

-- The seeker writes.
insert into public.messages (conversation_id, sender_id, body)
select conversation_id, '33333333-3333-4333-8333-333333333301', 'Salaam, a fixture message.'
  from fx;

select ok(
  (select not (c.last_message_at > coalesce(cp.last_read_at, '-infinity'))
     from public.conversations c
     join public.conversation_participants cp on cp.conversation_id = c.id
    where c.id = (select conversation_id from fx)
      and cp.user_id = '33333333-3333-4333-8333-333333333301'),
  'the sender''s own message does not make the thread unread for them'
);

select ok(
  (select c.last_message_at > coalesce(cp.last_read_at, '-infinity')
     from public.conversations c
     join public.conversation_participants cp on cp.conversation_id = c.id
    where c.id = (select conversation_id from fx)
      and cp.user_id = '11111111-1111-4111-8111-111111111101'),
  'the same message is unread for the other participant'
);

-- The scholar replies: now it is unread for the seeker and read for the scholar.
insert into public.messages (conversation_id, sender_id, body, created_at)
select conversation_id, '11111111-1111-4111-8111-111111111101', 'Wa alaikum salaam.',
       now() + interval '1 second'
  from fx;

select ok(
  (select c.last_message_at > coalesce(cp.last_read_at, '-infinity')
     from public.conversations c
     join public.conversation_participants cp on cp.conversation_id = c.id
    where c.id = (select conversation_id from fx)
      and cp.user_id = '33333333-3333-4333-8333-333333333301'),
  'a reply from the other party makes the thread unread for the first sender'
);

select ok(
  (select not (c.last_message_at > coalesce(cp.last_read_at, '-infinity'))
     from public.conversations c
     join public.conversation_participants cp on cp.conversation_id = c.id
    where c.id = (select conversation_id from fx)
      and cp.user_id = '11111111-1111-4111-8111-111111111101'),
  'and read for the replier'
);

-- The marker never moves backwards.
update public.conversation_participants
   set last_read_at = now() + interval '1 hour'
 where conversation_id = (select conversation_id from fx)
   and user_id = '33333333-3333-4333-8333-333333333301';

insert into public.messages (conversation_id, sender_id, body, created_at)
select conversation_id, '33333333-3333-4333-8333-333333333301', 'A later fixture message.',
       now() + interval '2 seconds'
  from fx;

select ok(
  (select cp.last_read_at = now() + interval '1 hour'
     from public.conversation_participants cp
    where cp.conversation_id = (select conversation_id from fx)
      and cp.user_id = '33333333-3333-4333-8333-333333333301'),
  'a later read marker is not moved backwards by sending'
);

-- ── The request rail names the applicant ────────────────────────────────────
insert into public.requests (id, seeker_id, title, mode)
values ('0e0e0e0e-0000-4000-8000-000000000042',
        '33333333-3333-4333-8333-333333333301',
        'Sender read marker fixture request',
        'online');

insert into public.request_applications (request_id, scholar_id, pitch)
values ('0e0e0e0e-0000-4000-8000-000000000042',
        '11111111-1111-4111-8111-111111111101',
        'A pitch long enough to satisfy the length check on applications.');

select alike(
  (select n.body from public.notifications n
    where n.user_id = '33333333-3333-4333-8333-333333333301'
      and n.data ->> 'requestId' = '0e0e0e0e-0000-4000-8000-000000000042'),
  'Hafiz Bilal Ahmed has offered to help with %',
  'the seeker''s notification names the applicant'
);

select ok(
  (select n.body !~* '(@|\+?\d{10})'
     from public.notifications n
    where n.user_id = '33333333-3333-4333-8333-333333333301'
      and n.data ->> 'requestId' = '0e0e0e0e-0000-4000-8000-000000000042'),
  'and carries no email address or phone number'
);

-- An erased applicant (0024 tombstone) degrades to a neutral noun, never to an
-- empty sentence or to the tombstone's placeholder name.
update public.profiles
   set deleted_at = now()
 where id = '11111111-1111-4111-8111-111111111108';

insert into public.request_applications (request_id, scholar_id, pitch)
values ('0e0e0e0e-0000-4000-8000-000000000042',
        '11111111-1111-4111-8111-111111111108',
        'Another pitch long enough to satisfy the length check on applications.');

select alike(
  (select n.body from public.notifications n
    where n.user_id = '33333333-3333-4333-8333-333333333301'
      and n.data ->> 'applicationId' = (
        select id::text from public.request_applications
         where request_id = '0e0e0e0e-0000-4000-8000-000000000042'
           and scholar_id = '11111111-1111-4111-8111-111111111108')),
  'A scholar has offered to help with %',
  'an applicant with no readable name reads as "A scholar"'
);

select * from finish();
rollback;
