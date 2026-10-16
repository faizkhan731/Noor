-- ═════════════════════════════════════════════════════════════════════════════
-- 0020 · Document expiry and re-verification
--
-- A `document_verified` badge is a claim about a moment: "we looked at these
-- certificates and they checked out." Some of those documents expire. A police
-- check from 2023 says nothing about 2026, and a badge that keeps asserting it
-- does is exactly the dishonesty PRD TS-8 exists to prevent.
--
-- So verification is not permanent state — it decays. This migration adds the
-- decay, the warning that precedes it, and the read staff use to see it coming.
--
-- Three rules, each deliberate:
--
--   1. **Only dated documents count.** `expires_on` is nullable because a hifz
--      certificate does not expire. A NULL is "no expiry", never "unknown".
--   2. **Any one expired document makes the whole verification stale.** The badge
--      claims the set was checked; if part of the set has lapsed, the claim
--      overstates. Erring the other way would keep a lapsed child-safety check
--      behind a badge that reads as current.
--   3. **Downgrade to `email_verified`, not `unverified`.** Their email really
--      was confirmed. Overstating the penalty is its own kind of inaccuracy.
--
-- TS-2 then re-applies itself for free: `search_scholars()` already withholds
-- services flagged `involves_minors` from scholars below `document_verified`, so
-- a downgrade pulls those services out of results with no extra code. There is a
-- pgTAP assertion on exactly that, because it is the kind of coupling that would
-- otherwise be broken silently by a future edit.
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── The read ────────────────────────────────────────────────────────────────
-- Staff-facing, and also what the maintenance job uses to decide. One definition
-- of "expiring", used by both, so the admin screen and the job can never
-- disagree about who is affected.
create or replace function public.expiring_verifications(p_within_days int default 30)
returns table (
  scholar_id        uuid,
  slug              text,
  full_name         text,
  current_level     public.verification_level,
  verified_at       timestamptz,
  earliest_expiry   date,
  days_remaining    int,
  expired_count     int,
  dated_document_count int
)
language sql
stable
security definer
set search_path = ''
as $$
  with backing as (
    -- The documents behind each scholar's most recent approved request.
    select s.id as scholar_id,
           d.id as document_id,
           d.expires_on
      from public.scholars s
      join public.verification_requests r
        on r.scholar_id = s.id
       and r.status = 'approved'
      join public.verification_request_documents rd on rd.request_id = r.id
      join public.documents d on d.id = rd.document_id
     where s.verification_level in ('document_verified', 'institution_endorsed')
       -- Only the latest approved request describes the current badge.
       and r.reviewed_at = (
         select max(r2.reviewed_at)
           from public.verification_requests r2
          where r2.scholar_id = s.id and r2.status = 'approved'
       )
       and d.expires_on is not null
  )
  select b.scholar_id,
         s.slug,
         p.full_name,
         s.verification_level,
         s.verified_at,
         min(b.expires_on),
         (min(b.expires_on) - current_date)::int,
         count(*) filter (where b.expires_on < current_date)::int,
         count(*)::int
    from backing b
    join public.scholars s on s.id = b.scholar_id
    join public.profiles p on p.id = s.id
   where public.is_staff()
   group by b.scholar_id, s.slug, p.full_name, s.verification_level, s.verified_at
  having min(b.expires_on) <= current_date + make_interval(days => greatest(p_within_days, 0))
   order by min(b.expires_on);
$$;

revoke execute on function public.expiring_verifications(int) from public, anon;
grant execute on function public.expiring_verifications(int) to authenticated, service_role;

-- ─── The decay ───────────────────────────────────────────────────────────────
create or replace function public.expire_stale_verifications()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row     record;
  v_count   int := 0;
begin
  -- Not `expiring_verifications()`: that function gates on is_staff(), and this
  -- runs as a scheduled job with no session user. Same predicate, stated once
  -- more rather than weakening the staff gate to share it.
  for v_row in
    select s.id, s.slug, s.verification_level, min(d.expires_on) as earliest
      from public.scholars s
      join public.verification_requests r
        on r.scholar_id = s.id and r.status = 'approved'
      join public.verification_request_documents rd on rd.request_id = r.id
      join public.documents d on d.id = rd.document_id
     where s.verification_level in ('document_verified', 'institution_endorsed')
       and d.expires_on is not null
       and r.reviewed_at = (
         select max(r2.reviewed_at)
           from public.verification_requests r2
          where r2.scholar_id = s.id and r2.status = 'approved'
       )
     group by s.id, s.slug, s.verification_level
    having min(d.expires_on) < current_date
  loop
    update public.scholars
       set verification_level = 'email_verified',
           verified_at = null
     where id = v_row.id;

    insert into public.notifications (user_id, kind, title, body, url, data)
    values (
      v_row.id,
      'verification',
      'Your verification needs renewing',
      'A document behind your Noor verification has passed its expiry date, so '
        || 'your badge has been set back until we can check a current copy. '
        || 'Upload a replacement and we will review it.',
      '/onboarding/scholar/documents',
      jsonb_build_object(
        'reason', 'document_expired',
        'expired_on', v_row.earliest,
        'previous_level', v_row.verification_level
      )
    );

    -- actor_id is null: nobody did this, a date did.
    insert into public.audit_log (actor_id, action, subject_type, subject_id, before, after)
    values (
      null,
      'verification.expired',
      'scholar',
      v_row.id::text,
      jsonb_build_object('verification_level', v_row.verification_level),
      jsonb_build_object('verification_level', 'email_verified', 'earliest_expiry', v_row.earliest)
    );

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke execute on function public.expire_stale_verifications() from public, anon, authenticated;
grant execute on function public.expire_stale_verifications() to service_role;

-- ─── The warning ─────────────────────────────────────────────────────────────
-- Losing a badge without notice, on a marketplace where the badge is most of
-- your visibility, would be a hostile surprise. This gives notice.
create or replace function public.warn_expiring_documents(p_within_days int default 30)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row   record;
  v_count int := 0;
begin
  for v_row in
    select s.id, min(d.expires_on) as earliest
      from public.scholars s
      join public.verification_requests r
        on r.scholar_id = s.id and r.status = 'approved'
      join public.verification_request_documents rd on rd.request_id = r.id
      join public.documents d on d.id = rd.document_id
     where s.verification_level in ('document_verified', 'institution_endorsed')
       and d.expires_on is not null
       and r.reviewed_at = (
         select max(r2.reviewed_at)
           from public.verification_requests r2
          where r2.scholar_id = s.id and r2.status = 'approved'
       )
     group by s.id
    having min(d.expires_on) >= current_date
       and min(d.expires_on) <= current_date + make_interval(days => greatest(p_within_days, 0))
  loop
    -- Idempotent by expiry date, not by day: the job may run hourly, and a
    -- scholar should hear about a given lapse once, not once per run.
    if not exists (
      select 1 from public.notifications n
       where n.user_id = v_row.id
         and n.kind = 'verification'
         and n.data->>'reason' = 'document_expiring'
         and (n.data->>'expires_on')::date = v_row.earliest
    ) then
      insert into public.notifications (user_id, kind, title, body, url, data)
      values (
        v_row.id,
        'verification',
        'A verification document expires soon',
        'One of the documents behind your Noor verification expires on '
          || to_char(v_row.earliest, 'FMDD Mon YYYY')
          || '. Upload a current copy before then to keep your badge.',
        '/onboarding/scholar/documents',
        jsonb_build_object('reason', 'document_expiring', 'expires_on', v_row.earliest)
      );
      v_count := v_count + 1;
    end if;
  end loop;

  return v_count;
end;
$$;

revoke execute on function public.warn_expiring_documents(int) from public, anon, authenticated;
grant execute on function public.warn_expiring_documents(int) to service_role;

-- ─── Pending enquiries that nobody answered ──────────────────────────────────
-- Carried here from the M6 deferred list. A pending enquiry with no reply is not
-- neutral: it sits in a seeker's dashboard implying someone might still respond.
-- The transition trigger already permits pending → expired; this is what
-- actually walks it.
create or replace function public.expire_stale_bookings()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int := 0;
begin
  with expired as (
    update public.bookings
       set status = 'expired'
     where status = 'pending'
       and expires_at < now()
    returning id, seeker_id, reference
  ), notified as (
    insert into public.notifications (user_id, kind, title, body, url, data)
    select e.seeker_id,
           'booking_update',
           'Your enquiry expired',
           'Enquiry ' || e.reference || ' passed its reply window without an answer. '
             || 'You can send it to another scholar whenever you are ready.',
           '/dashboard/requests/' || e.id::text,
           jsonb_build_object('reason', 'no_reply')
      from expired e
    returning 1
  )
  select count(*) into v_count from expired;

  return v_count;
end;
$$;

revoke execute on function public.expire_stale_bookings() from public, anon, authenticated;
grant execute on function public.expire_stale_bookings() to service_role;
