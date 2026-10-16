-- ═════════════════════════════════════════════════════════════════════════════
-- Loop closure: redaction, review immutability, safeguarding partition
--
-- Three guarantees that are easy to state and easy to quietly break:
--
--   I3    contact details are stripped from messages before acceptance
--   H3    a scholar may reply to a review, and may never edit one
--   UF-7  a moderator cannot reach a safeguarding report
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

select
  (select id from public.scholars order by slug limit 1) as scholar_id,
  (select id from public.profiles
    where id <> (select id from public.scholars order by slug limit 1)
    order by id limit 1) as seeker_id,
  (select id from public.services where slug = 'nikah') as service_id
\gset

insert into public.bookings (seeker_id, scholar_id, service_id, message)
values (:'seeker_id', :'scholar_id', :'service_id', 'Loop closure test');

select id as booking_id from public.bookings where message = 'Loop closure test' \gset

-- ─── A conversation exists from the moment of enquiry ────────────────────────
-- Created with the booking, not on acceptance: a scholar may want to ask a
-- question before deciding, and that is exactly when redaction matters.
select isnt_empty(
  $$ select id from public.conversations where booking_id = '$$ || :'booking_id' || $$' $$,
  'a conversation is created with the booking'
);

select is(
  (select count(*)::int from public.conversation_participants p
     join public.conversations c on c.id = p.conversation_id
    where c.booking_id = :'booking_id'),
  2,
  'both parties are participants'
);

select id as conversation_id from public.conversations where booking_id = :'booking_id' \gset

-- ─── I3 · redaction before acceptance ────────────────────────────────────────
insert into public.messages (conversation_id, sender_id, body)
values (:'conversation_id', :'seeker_id', 'Call me on 09876 543210 or email me at a.person@example.com');

select id as msg_id from public.messages
 where conversation_id = :'conversation_id' order by id desc limit 1 \gset

select ok(
  (select body not like '%543210%' from public.messages where id = :'msg_id'),
  'a phone number is stripped before acceptance'
);

select ok(
  (select body not like '%@example.com%' from public.messages where id = :'msg_id'),
  'an email address is stripped before acceptance'
);

select is(
  (select redacted from public.messages where id = :'msg_id'),
  true,
  'the message is flagged as redacted so the sender can be told'
);

-- NOTE: every insert in this transaction shares one created_at, because now()
-- is fixed for the transaction. Ordering below uses the bigserial id, which is
-- monotonic regardless.

-- Spaced-out digits are still digits.
insert into public.messages (conversation_id, sender_id, body)
values (:'conversation_id', :'seeker_id', 'my number is 9 8 7 6 5 4 3 2 1 0 ok');

select ok(
  (select body not like '%9 8 7 6%' from public.messages
    where conversation_id = :'conversation_id' order by id desc limit 1),
  'digits separated by spaces are still caught'
);

-- Ordinary text must survive untouched, or the feature is unusable.
insert into public.messages (conversation_id, sender_id, body)
values (:'conversation_id', :'scholar_id', 'I teach Tuesdays and Thursdays, around 6pm.');

select is(
  (select redacted from public.messages where conversation_id = :'conversation_id'
    order by id desc limit 1),
  false,
  'an ordinary message is left alone and not flagged'
);

-- ─── After acceptance, no redaction ──────────────────────────────────────────
update public.bookings set status = 'accepted' where id = :'booking_id';

insert into public.messages (conversation_id, sender_id, body)
values (:'conversation_id', :'scholar_id', 'Reach me on 09876 543210.');

select ok(
  (select body like '%543210%' from public.messages
    where conversation_id = :'conversation_id' order by id desc limit 1),
  'once accepted, details pass through — both parties already have them'
);

-- ─── H3 · review immutability ────────────────────────────────────────────────
update public.bookings set status = 'confirmed' where id = :'booking_id';
update public.bookings set status = 'completed' where id = :'booking_id';

insert into public.reviews (booking_id, scholar_id, author_id, rating, body)
values (:'booking_id', :'scholar_id', :'seeker_id', 4, 'Very good, a little rushed at the end.');

select id as review_id from public.reviews where booking_id = :'booking_id' \gset

set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', :'scholar_id', 'role', 'authenticated')::text, true);

select throws_ok(
  $$ update public.reviews set rating = 5 where id = '$$ || :'review_id' || $$' $$,
  '42501', null,
  'a scholar cannot change the rating they were given'
);

select throws_ok(
  $$ update public.reviews set body = 'Actually it was perfect' where id = '$$ || :'review_id' || $$' $$,
  '42501', null,
  'a scholar cannot rewrite the review text'
);

select throws_ok(
  $$ update public.reviews set is_hidden = true where id = '$$ || :'review_id' || $$' $$,
  '42501', null,
  'a scholar cannot hide a review they dislike'
);

select lives_ok(
  $$ update public.reviews set scholar_reply = 'Thank you — noted about the ending.'
      where id = '$$ || :'review_id' || $$' $$,
  'a scholar CAN add a reply'
);

select throws_ok(
  $$ update public.reviews set scholar_reply = 'Second thoughts' where id = '$$ || :'review_id' || $$' $$,
  '42501', null,
  'and only once'
);

reset role;

-- ─── UF-7 · the safeguarding partition ───────────────────────────────────────
insert into public.reports (reporter_id, subject_type, subject_id, reason, is_safeguarding)
values (:'seeker_id', 'review', :'review_id', 'safeguarding concern', true);

select id as report_id from public.reports where is_safeguarding order by created_at desc limit 1 \gset

set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', :'seeker_id', 'role', 'authenticated', 'user_role', 'moderator')::text,
  true);

select throws_ok(
  $$ select public.resolve_report('$$ || :'report_id' || $$', 'dismissed') $$,
  '42501', null,
  'a moderator cannot resolve a safeguarding report even knowing its id'
);

reset role;

select * from finish();
rollback;
