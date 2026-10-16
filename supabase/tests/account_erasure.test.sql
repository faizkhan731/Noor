-- ═════════════════════════════════════════════════════════════════════════════
-- Account erasure (0024)
--
-- Erasure is the one operation where "it mostly worked" is indistinguishable
-- from a serious failure, in either direction:
--
--   too little  — personal data survives a deletion request
--   too much    — a scholar's reviews vanish because a seeker closed an account,
--                 or a safeguarding report is destroyed on request
--
-- Both directions are asserted here. The retention half matters most: it depends
-- on FK delete rules elsewhere in the schema (`reviews.author_id` CASCADE,
-- `reports.reporter_id` SET NULL), so a future migration could break it without
-- touching 0024 at all.
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(19);

-- ─── Fixtures ────────────────────────────────────────────────────────────────
select
  (select id from public.scholars order by slug limit 1) as sch,
  (select id from public.profiles
    where id <> (select id from public.scholars order by slug limit 1)
    order by id limit 1) as seeker,
  (select id from public.services where slug = 'imamat') as svc
\gset

-- Give the seeker something of every kind that erasure has to reason about.
update public.profiles
   set full_name = 'Erasure Subject', phone = '+919990001111',
       date_of_birth = '1990-01-01', avatar_url = 'https://example.test/a.png',
       display_name = 'Subject'
 where id = :'seeker';

update auth.users set email = 'erasure-subject@example.test' where id = :'seeker';

insert into public.documents (owner_id, kind, storage_path)
values (:'seeker', 'govt_id', 'seeker/id.pdf');

insert into public.notifications (user_id, kind, title)
values (:'seeker', 'system', 'A notification');

insert into public.bookings (seeker_id, scholar_id, service_id, message, status)
values (:'seeker', :'sch', :'svc', 'Booking that must survive erasure', 'completed')
returning id as bk \gset

insert into public.reviews (booking_id, scholar_id, author_id, rating, body)
values (:'bk', :'sch', :'seeker', 2, 'A critical review that must survive erasure');

insert into public.reports (reporter_id, subject_type, subject_id, reason)
values (:'seeker', 'scholar', :'sch'::text, 'safeguarding concern that must survive');

-- ─── Authorisation ───────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', '00000000-0000-0000-0000-0000000000fe', 'user_role', 'seeker')::text, true);

select throws_ok(
  $$ select public.erase_account('$$ || :'seeker' || $$') $$,
  '42501', null,
  'erase_account(uuid) is not reachable by an ordinary signed-in user'
);

select set_config('request.jwt.claims',
  json_build_object('sub', '00000000-0000-0000-0000-0000000000ad', 'user_role', 'admin')::text, true);

select throws_ok(
  $$ select public.erase_my_account() $$,
  '42501', null,
  'staff cannot self-erase — it would orphan the audit trail and can lock out the queue'
);

reset role;
select set_config('request.jwt.claims', null, true);

-- ─── The erasure ─────────────────────────────────────────────────────────────
select is(
  (select (public.erase_account(:'seeker'::uuid) ->> 'already_erased')::boolean),
  false,
  'the first erasure reports that it did the work'
);

-- ─── Erased ──────────────────────────────────────────────────────────────────
select is(
  (select full_name from public.profiles where id = :'seeker'),
  'Deleted account',
  'the name is replaced, not merely hidden'
);

select ok(
  (select phone is null and date_of_birth is null and avatar_url is null
       and display_name is null and gender is null
     from public.profiles where id = :'seeker'),
  'every other identifying column on the profile is cleared'
);

select isnt(
  (select deleted_at from public.profiles where id = :'seeker'),
  null,
  'deleted_at is stamped, so search and public reads exclude the row'
);

select ok(
  (select email like '%@deleted.invalid' from auth.users where id = :'seeker'),
  'the address is replaced with one at a TLD that can never resolve (RFC 2606)'
);

select ok(
  (select encrypted_password is null and banned_until = 'infinity'::timestamptz
     from auth.users where id = :'seeker'),
  'the credential is destroyed and the account banned, so sign-in is impossible'
);

select is(
  (select count(*)::int from auth.identities where user_id = :'seeker'),
  0,
  'OAuth identities are dropped — otherwise Google sign-in would still resolve'
);

select is(
  (select count(*)::int from public.documents where owner_id = :'seeker'),
  0,
  'identity documents are deleted outright (TS-6)'
);

select is(
  (select count(*)::int from public.notifications where user_id = :'seeker'),
  0,
  'notifications go — nobody else has an interest in them'
);

select is(
  (select count(*)::int from public.user_roles where user_id = :'seeker'),
  0,
  'roles are revoked, so a re-registration starts from nothing'
);

-- ─── Retained ────────────────────────────────────────────────────────────────
-- The half that a careless "just delete the row" would destroy.
select is(
  (select count(*)::int from public.reviews where author_id = :'seeker'),
  1,
  'the critical review survives — closing an account is not a way to withdraw it'
);

select is(
  (select body from public.reviews where author_id = :'seeker'),
  'A critical review that must survive erasure',
  'and it survives intact, not blanked'
);

select is(
  (select count(*)::int from public.bookings where id = :'bk'),
  1,
  'the booking survives — the scholar''s record of the engagement is theirs'
);

select is(
  (select count(*)::int from public.reports where subject_id = :'sch'::text),
  1,
  'the safeguarding report survives an erasure request'
);

select is(
  (select count(*)::int from public.audit_log
    where action = 'account.erased' and subject_id = :'seeker'::text),
  1,
  'the erasure is audited'
);

-- ─── Idempotence ─────────────────────────────────────────────────────────────
select is(
  (select (public.erase_account(:'seeker'::uuid) ->> 'already_erased')::boolean),
  true,
  'a second erasure is a no-op rather than an error'
);

select is(
  (select count(*)::int from public.audit_log
    where action = 'account.erased' and subject_id = :'seeker'::text),
  1,
  'and it does not write a second audit row'
);

select * from finish();
rollback;
