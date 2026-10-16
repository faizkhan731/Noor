-- ═════════════════════════════════════════════════════════════════════════════
-- Document expiry and re-verification (0020)
--
-- Verification is a claim about a moment, and some of the documents behind it
-- expire. These tests pin the decay rules, because every one of them is a way
-- the product could keep asserting something that stopped being true:
--
--   * a lapsed document must cost the badge
--   * a document with no expiry date must never cost it
--   * the downgrade must re-apply the TS-2 child-safety gate, which it does only
--     because `search_scholars()` reads `verification_level`
--   * running the job twice must not notify twice
--
-- Ids come from \gset for the same reason as trust_rail: the tests switch roles.
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

-- ─── Fixtures ────────────────────────────────────────────────────────────────
select
  (select id from public.scholars order by slug limit 1) as scholar_id,
  (select slug from public.scholars order by slug limit 1) as scholar_slug
\gset

-- Put the scholar in the state the decay is supposed to act on.
update public.scholars
   set verification_level = 'document_verified', verified_at = now() - interval '2 years'
 where id = :'scholar_id';

insert into public.verification_requests (scholar_id, requested_level, status, reviewed_at)
values (:'scholar_id', 'document_verified', 'approved', now() - interval '2 years');

select id as request_id from public.verification_requests
 where scholar_id = :'scholar_id' and status = 'approved'
 order by reviewed_at desc limit 1
\gset

-- A government ID, which expires, and a hifz certificate, which does not.
insert into public.documents (owner_id, kind, storage_path, expires_on)
values (:'scholar_id', 'govt_id', 'test/lapsed.pdf', current_date - 10)
returning id as lapsed_doc \gset

insert into public.documents (owner_id, kind, storage_path, expires_on)
values (:'scholar_id', 'hifz_certificate', 'test/forever.pdf', null)
returning id as undated_doc \gset

insert into public.verification_request_documents (request_id, document_id)
values (:'request_id', :'lapsed_doc'), (:'request_id', :'undated_doc');

-- ─── The read ────────────────────────────────────────────────────────────────
-- Staff, because expiring_verifications() gates on is_staff(). Note that the
-- `postgres` superuser does *not* satisfy that gate: the role comes from a JWT
-- claim, not from the database role, so a superuser with no claim reads 'seeker'.
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', '00000000-0000-0000-0000-0000000000ad', 'user_role', 'admin')::text,
  true);

select is(
  (select count(*)::int from public.expiring_verifications(30)
    where scholar_id = :'scholar_id'),
  1,
  'a scholar with a lapsed document appears in expiring_verifications()'
);

select is(
  (select dated_document_count from public.expiring_verifications(30)
    where scholar_id = :'scholar_id'),
  1,
  'the undated document is not counted — NULL expires_on means no expiry, not unknown'
);

select is(
  (select expired_count from public.expiring_verifications(30)
    where scholar_id = :'scholar_id'),
  1,
  'the lapsed document is counted as expired'
);

select ok(
  (select days_remaining from public.expiring_verifications(30)
    where scholar_id = :'scholar_id') < 0,
  'days_remaining is negative once the date has passed'
);

-- ─── The staff gate ──────────────────────────────────────────────────────────
select set_config('request.jwt.claims',
  json_build_object('sub', '00000000-0000-0000-0000-0000000000fe', 'user_role', 'seeker')::text,
  true);

select is(
  (select count(*)::int from public.expiring_verifications(30)),
  0,
  'expiring_verifications() returns nothing to a non-staff caller'
);

select throws_ok(
  $$ select public.expire_stale_verifications() $$,
  '42501',
  null,
  'expire_stale_verifications() is not executable by an ordinary signed-in user'
);

reset role;
select set_config('request.jwt.claims', null, true);

-- ─── The decay ───────────────────────────────────────────────────────────────
select is(
  (select public.expire_stale_verifications()),
  1,
  'the job downgrades exactly the one affected scholar'
);

select is(
  (select verification_level::text from public.scholars where id = :'scholar_id'),
  'email_verified',
  'the badge falls back to email_verified, not unverified — the email was real'
);

select is(
  (select verified_at from public.scholars where id = :'scholar_id'),
  null,
  'verified_at is cleared, so no surface can render a stale "checked on" date'
);

select is(
  (select count(*)::int from public.notifications
    where user_id = :'scholar_id'
      and kind = 'verification'
      and data->>'reason' = 'document_expired'),
  1,
  'the scholar is told, once'
);

select is(
  (select count(*)::int from public.audit_log
    where action = 'verification.expired' and subject_id = :'scholar_id'::text),
  1,
  'the downgrade is audited'
);

select is(
  (select actor_id from public.audit_log
    where action = 'verification.expired' and subject_id = :'scholar_id'::text),
  null,
  'the audit row has no actor — a date did this, not a person'
);

-- ─── Idempotence ─────────────────────────────────────────────────────────────
select is(
  (select public.expire_stale_verifications()),
  0,
  'a second run is a no-op: the scholar no longer qualifies'
);

-- ─── TS-2 falls out of the downgrade ─────────────────────────────────────────
-- This is the assertion that matters most. `search_scholars()` withholds
-- services flagged `involves_minors` from scholars below document_verified, so
-- losing the badge must also remove those listings — without any code in 0020
-- knowing that rule exists.
select ok(
  not exists (
    select 1
      from public.search_scholars(p_service_ids => (
             select array_agg(sv.id)
               from public.services sv
              where sv.involves_minors
           )) r
     where r.slug = :'scholar_slug'
  ),
  'a downgraded scholar stops appearing in searches for services involving minors (TS-2)'
);

select * from finish();
rollback;
