-- ─────────────────────────────────────────────────────────────────────────────
-- conversation_counterparties() — migration 0040
--
-- The inbox rendered every thread as "Someone": `conversation_participants` is
-- self-read, so the caller could never see who else was in a conversation. This
-- function names the other party per conversation. As with 0029, most of what
-- is asserted here is what it *cannot* do — no contact column, no user id, no
-- answer for anyone but the caller, and no widening of `profiles`.
-- ─────────────────────────────────────────────────────────────────────────────
begin;
select plan(12);

-- ── The return type cannot express contact details, or even a user id ──────
select is(
  (select pg_get_function_result(p.oid)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'conversation_counterparties'),
  'TABLE(conversation_id uuid, display_name text)',
  'returns a conversation id and a display name only'
);

select ok(
  (select pg_get_function_result(p.oid)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'conversation_counterparties')
  !~* '(phone|email|birth|gender|address|user_id|seeker_id|scholar_id)',
  'no contact-bearing column and no party id can appear in the result'
);

-- ── SECURITY DEFINER, search_path pinned, signed-in callers only ────────────
select ok(
  (select p.prosecdef
          and coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=%'
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'conversation_counterparties'),
  'security definer with a pinned search_path'
);

select ok(
  has_function_privilege('authenticated', 'public.conversation_counterparties()', 'execute'),
  'authenticated may call it'
);

select ok(
  not has_function_privilege('anon', 'public.conversation_counterparties()', 'execute'),
  'anon may not'
);

-- ── Fixtures, through the real triggers ─────────────────────────────────────
-- A booking creates its conversation (0017); an application creates its own
-- (0032). Seeded seeker …301, seeded scholars …101 and …108.
insert into public.bookings (seeker_id, scholar_id, service_id, mode, message)
select '33333333-3333-4333-8333-333333333301',
       '11111111-1111-4111-8111-111111111101',
       (select id from public.services limit 1),
       'online',
       'conversation counterparty fixture';

insert into public.requests (id, seeker_id, title, mode)
values ('0e0e0e0e-0000-4000-8000-000000000040',
        '33333333-3333-4333-8333-333333333301',
        'Conversation counterparty fixture request',
        'online');

insert into public.request_applications (request_id, scholar_id, pitch)
values ('0e0e0e0e-0000-4000-8000-000000000040',
        '11111111-1111-4111-8111-111111111108',
        'A pitch long enough to satisfy the length check on applications.');

-- ── The seeker learns each scholar's name, keyed by the right conversation ──
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-4333-8333-333333333301","user_role":"seeker"}';

select is(
  (select cc.display_name
     from public.conversation_counterparties() cc
     join public.conversations c on c.id = cc.conversation_id
     join public.bookings b on b.id = c.booking_id
    where b.message = 'conversation counterparty fixture'),
  'Hafiz Bilal Ahmed',
  'booking rail: the seeker sees the scholar''s name on that booking''s thread'
);

select is(
  (select cc.display_name
     from public.conversation_counterparties() cc
     join public.conversations c on c.id = cc.conversation_id
     join public.request_applications ra on ra.id = c.application_id
    where ra.request_id = '0e0e0e0e-0000-4000-8000-000000000040'),
  'Hafiz Rashid Alam',
  'request rail: the seeker sees the applicant''s name on that application''s thread'
);

select is(
  (select count(*)::int
     from public.conversation_counterparties()
    where display_name = 'Fatima Sheikh'),
  0,
  'the caller is never their own counterparty'
);

-- ── The scholar's side, including the half no table read can reach ─────────
-- A scholar cannot read `requests`, so `requests.seeker_id` is invisible to
-- them; this is the case that rendered "Message Someone" on /applications.
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111108","user_role":"scholar"}';

select is(
  (select cc.display_name
     from public.conversation_counterparties() cc
     join public.conversations c on c.id = cc.conversation_id
     join public.request_applications ra on ra.id = c.application_id
    where ra.request_id = '0e0e0e0e-0000-4000-8000-000000000040'),
  'Fatima Sheikh',
  'request rail: the applicant scholar sees the seeker''s name'
);

-- Sharing a conversation still grants no read on the other party's row — the
-- threat stated directly: a relationship-scoped policy would make this 1.
select is(
  (select count(*)::int from public.profiles
    where id = '33333333-3333-4333-8333-333333333301'),
  0,
  'a conversation partner still cannot read the other party''s profile row'
);

-- Still only their own participant row: the function did not need, and must
-- not be replaced by, a wider conversation_participants policy.
select is(
  (select count(*)::int from public.conversation_participants
    where user_id <> '11111111-1111-4111-8111-111111111108'),
  0,
  'conversation_participants stays self-read'
);

-- ── Nobody else's conversations, whatever their role ────────────────────────
-- An identity that exists nowhere, so live data can never make this flaky
-- (see the note in counterparty_names.test.sql).
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-8000-00000000dead","user_role":"admin"}';

select is(
  (select count(*)::int from public.conversation_counterparties()),
  0,
  'a caller in no conversations gets nothing — the admin role borrows nobody''s'
);

select * from finish();
rollback;
