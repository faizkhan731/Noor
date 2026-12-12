-- ═════════════════════════════════════════════════════════════════════════════
-- Google Meet lessons (0049, ADR-015)
--
--   * the encrypted refresh token is unreachable by any client role
--   * a user learns only their own connection state
--   * a teacher cannot write a meeting URL, nor point one at a non-Meet host
--   * both parties can read the link; a stranger cannot
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

select '33333333-3333-4333-8333-333333333301'::uuid as seeker_id,
       '11111111-1111-4111-8111-111111111101'::uuid as scholar_id,
       '11111111-1111-4111-8111-111111111107'::uuid as other_id
\gset

insert into public.bookings (seeker_id, scholar_id, service_id, message, status)
values (:'seeker_id', :'scholar_id', 11, 'MEET-TEST', 'pending')
returning id as b_id \gset
update public.bookings set status = 'accepted' where id = :'b_id';

-- Fixture rows as the table owner (stands in for service_role, which bypasses RLS).
insert into public.google_connections (user_id, refresh_token_enc)
values (:'scholar_id', 'v1.aaaa.bbbb.cccc'), (:'other_id', 'v1.dddd.eeee.ffff');

insert into public.booking_meetings (booking_id, url)
values (:'b_id', 'https://meet.google.com/abc-defg-hij');

select col_is_pk('public', 'google_connections', 'user_id', 'one connection per user');
select is(
  (select count(*)::int from pg_policy where polrelid = 'public.google_connections'::regclass),
  0, 'google_connections has no policy at all');

-- ─── As the connected teacher ────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims',
  format('{"sub":"%s","user_role":"scholar"}', :'scholar_id'), true);

select throws_ok($$ select refresh_token_enc from public.google_connections $$,
  '42501', null, 'a signed-in user cannot select the token column');
select throws_ok($$ select user_id from public.google_connections $$,
  '42501', null, 'nor any other column of the table');
select throws_ok(
  format($$ insert into public.google_connections (user_id, refresh_token_enc)
            values ('%s', 'v1.x.y.z') $$, :'scholar_id'),
  '42501', null, 'nor write to it');
select is(public.my_google_connection(), true, 'the teacher learns they are connected');

select is((select count(*)::int from public.booking_meetings), 1,
  'the teacher can read the link for their booking');
select throws_ok(
  format($$ update public.booking_meetings set url = 'https://meet.google.com/zzz-zzzz-zzz'
             where booking_id = '%s' $$, :'b_id'),
  '42501', null, 'the teacher cannot change the link');
select throws_ok(
  $$ insert into public.booking_meetings (booking_id, url) values (gen_random_uuid(), 'https://evil.example/x') $$,
  '42501', null, 'the teacher cannot insert a link of their own');

-- ─── As the seeker ───────────────────────────────────────────────────────────
select set_config('request.jwt.claims',
  format('{"sub":"%s","user_role":"seeker"}', :'seeker_id'), true);
select is(public.my_google_connection(), false, 'a user without a connection sees false, not another user''s state');
select is((select count(*)::int from public.booking_meetings), 1, 'the student can read the link');

-- ─── As a stranger ───────────────────────────────────────────────────────────
select set_config('request.jwt.claims',
  format('{"sub":"%s","user_role":"scholar"}', :'other_id'), true);
select is((select count(*)::int from public.booking_meetings), 0,
  'a stranger sees no link');

-- ─── anon, then the URL shape (as owner) ─────────────────────────────────────
reset role;
set local role anon;
select throws_ok($$ select 1 from public.google_connections $$, '42501', null,
  'anon cannot reach google_connections');
reset role;
select throws_ok(
  format($$ insert into public.booking_meetings (booking_id, url) values ('%s', 'https://evil.example/x') $$, :'b_id'),
  null, null, 'even the server cannot store a non-Meet URL (check constraint)');

select * from finish();
rollback;
