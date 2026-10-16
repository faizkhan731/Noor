-- ═════════════════════════════════════════════════════════════════════════════
-- Booking state machine, review integrity, and contact privacy
--
-- These are the three guarantees the product's trust claims rest on. Each is
-- enforced in the database, so each is tested against the database rather than
-- against the code that is supposed to call it.
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(19);

-- Two seeded people: one acts as the seeker, one as the scholar.
create temporary table t_ids on commit drop as
select
  (select id from public.scholars order by slug limit 1) as scholar_id,
  (select id from public.profiles
    where id <> (select id from public.scholars order by slug limit 1)
    order by id limit 1)                                 as seeker_id,
  (select id from public.services where slug = 'quran-teaching') as service_id;

insert into public.bookings (seeker_id, scholar_id, service_id, message)
select seeker_id, scholar_id, service_id, 'Test enquiry' from t_ids;

create temporary view t_booking as
  select b.* from public.bookings b where b.message = 'Test enquiry' limit 1;

-- ─── Booking state machine ───────────────────────────────────────────────────
select is((select status::text from t_booking), 'pending', 'a new booking starts pending');

-- The 4-argument form with a null expected message: we assert the SQLSTATE, not
-- the wording, so rephrasing the exception never breaks the test.
select throws_ok(
  $$ update public.bookings set status = 'completed' where message = 'Test enquiry' $$,
  '23514', null,
  'pending → completed is rejected by the database, not merely by the UI'
);

select throws_ok(
  $$ update public.bookings set status = 'in_progress' where message = 'Test enquiry' $$,
  '23514', null,
  'pending → in_progress is rejected'
);

select lives_ok(
  $$ update public.bookings set status = 'accepted' where message = 'Test enquiry' $$,
  'pending → accepted is allowed'
);

-- ─── Contact gating (PRD TS-1) ───────────────────────────────────────────────
select isnt((select contact_unlocked_at from t_booking), null,
  'accepting stamps contact_unlocked_at, which is what releases contact details');

select isnt((select responded_at from t_booking), null,
  'accepting records responded_at, which feeds response_rate');

-- ─── Audit trail ─────────────────────────────────────────────────────────────
select cmp_ok(
  (select count(*) from public.booking_events e join t_booking b on b.id = e.booking_id),
  '>=', 2::bigint,
  'every status change writes an immutable booking_events row'
);

-- ─── Reach a completed booking legally ───────────────────────────────────────
select lives_ok(
  $$ update public.bookings set status = 'confirmed' where message = 'Test enquiry';
     update public.bookings set status = 'completed' where message = 'Test enquiry' $$,
  'accepted → confirmed → completed is the legal path to a reviewable booking'
);

-- ─── Review integrity (PRD H1) ───────────────────────────────────────────────
select lives_ok(
  $$ insert into public.reviews (booking_id, scholar_id, author_id, rating)
     select b.id, b.scholar_id, b.seeker_id, 5
       from public.bookings b where b.message = 'Test enquiry' $$,
  'a completed booking can be reviewed'
);

select is(
  (select rating_avg from public.scholars s join t_ids i on i.scholar_id = s.id),
  5.00::numeric(3,2),
  'the review trigger recomputes rating_avg with no manual update'
);

select is(
  (select rating_count from public.scholars s join t_ids i on i.scholar_id = s.id),
  1,
  'the review trigger recomputes rating_count'
);

select throws_ok(
  $$ insert into public.reviews (booking_id, scholar_id, author_id, rating)
     select b.id, b.scholar_id, b.seeker_id, 1
       from public.bookings b where b.message = 'Test enquiry' $$,
  '23505', null,
  'a booking can carry at most one review — review bombing is structurally impossible'
);

-- ─── Contact privacy: the public read path cannot expose contact data ────────
-- The return TYPE is the guarantee. If phone or email ever appear there, every
-- caller leaks them at once, so the type is what gets asserted.
select ok(
  (select bool_and(
     pg_get_function_result(p.oid) not like '%phone%'
       and pg_get_function_result(p.oid) not like '%email%')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('search_scholars', 'scholar_public_profile')),
  'neither public read RPC can return phone or email (PRD TS-1)'
);


-- ─── Recurrence (0023) ───────────────────────────────────────────────────────
-- A weekly pattern is the shape most real engagements take, so the rules that
-- keep it meaningful belong in the database and not in whichever form wrote it.
select
  (select id from public.scholars order by slug limit 1) as rec_scholar,
  (select id from public.profiles
    where id <> (select id from public.scholars order by slug limit 1)
    order by id limit 1) as rec_seeker,
  (select id from public.services where slug = 'tarawih') as rec_service
\gset

select lives_ok(
  $$ insert into public.bookings
       (seeker_id, scholar_id, service_id, message, starts_on, recurs_weekly_on, recurs_until)
     values ('$$ || :'rec_seeker' || $$', '$$ || :'rec_scholar' || $$', $$ || :'rec_service' || $$,
             'Recurrence accepted', current_date + 7, array[2,4]::smallint[], current_date + 200) $$,
  'a weekly pattern with a start and an end is accepted'
);

select throws_ok(
  $$ insert into public.bookings
       (seeker_id, scholar_id, service_id, message, starts_on, recurs_weekly_on)
     values ('$$ || :'rec_seeker' || $$', '$$ || :'rec_scholar' || $$', $$ || :'rec_service' || $$,
             'Duplicate weekday', current_date + 8, array[2,2]::smallint[]) $$,
  '23514', null,
  'the same weekday twice is rejected — BYDAY=TU,TU is not a schedule'
);

select throws_ok(
  $$ insert into public.bookings
       (seeker_id, scholar_id, service_id, message, starts_on, recurs_weekly_on)
     values ('$$ || :'rec_seeker' || $$', '$$ || :'rec_scholar' || $$', $$ || :'rec_service' || $$,
             'Empty pattern', current_date + 9, array[]::smallint[]) $$,
  '23514', null,
  'an empty array is rejected: "repeats on no days" is a bug, NULL means one-off'
);

select throws_ok(
  $$ insert into public.bookings
       (seeker_id, scholar_id, service_id, message, starts_on, recurs_weekly_on)
     values ('$$ || :'rec_seeker' || $$', '$$ || :'rec_scholar' || $$', $$ || :'rec_service' || $$,
             'Bad weekday', current_date + 10, array[7]::smallint[]) $$,
  '23514', null,
  'weekday 7 is rejected — the range is 0 (Sunday) to 6'
);

select throws_ok(
  $$ insert into public.bookings
       (seeker_id, scholar_id, service_id, message, recurs_weekly_on)
     values ('$$ || :'rec_seeker' || $$', '$$ || :'rec_scholar' || $$', $$ || :'rec_service' || $$,
             'No start date', array[1]::smallint[]) $$,
  '23514', null,
  'a recurrence with no start date is rejected — there is nothing to recur from'
);

select throws_ok(
  $$ insert into public.bookings
       (seeker_id, scholar_id, service_id, message, starts_on, recurs_weekly_on, recurs_until)
     values ('$$ || :'rec_seeker' || $$', '$$ || :'rec_scholar' || $$', $$ || :'rec_service' || $$,
             'Ends before it starts', current_date + 30, array[1]::smallint[], current_date + 10) $$,
  '23514', null,
  'a pattern that ends before it starts is rejected'
);

select * from finish();
rollback;
