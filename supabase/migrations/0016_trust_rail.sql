-- ═════════════════════════════════════════════════════════════════════════════
-- 0016 · Trust rail: contact gating and verification decisions
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── Contact reveal (PRD TS-1) ───────────────────────────────────────────────
-- The ONLY path to another user's phone or email.
--
-- Contact details are not a column anyone can select: `profiles.phone` is
-- readable only by its owner under RLS, and email lives in `auth.users`, which
-- no client role can read at all. This function is the single, audited hole in
-- that wall, and it opens only when a booking has actually been accepted.
--
-- SECURITY DEFINER is required to read auth.users, so every branch below is a
-- guard: caller must be a party to the booking, and the booking must have
-- reached `accepted`.
create or replace function public.booking_contact(p_booking_id uuid)
returns table (
  party      text,        -- 'seeker' | 'scholar' — whose details these are
  full_name  text,
  phone      text,
  email      text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_caller  uuid := (select auth.uid());
  v_booking public.bookings%rowtype;
  v_other   uuid;
begin
  if v_caller is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select * into v_booking from public.bookings b where b.id = p_booking_id;

  if v_booking.id is null then
    raise exception 'booking not found' using errcode = 'P0002';
  end if;

  if v_caller <> v_booking.seeker_id and v_caller <> v_booking.scholar_id then
    raise exception 'not a party to this booking' using errcode = '42501';
  end if;

  -- The gate. Until the scholar accepts, neither side sees the other.
  if v_booking.contact_unlocked_at is null then
    return;
  end if;

  v_other := case when v_caller = v_booking.seeker_id
                  then v_booking.scholar_id
                  else v_booking.seeker_id end;

  return query
  select case when v_other = v_booking.scholar_id then 'scholar' else 'seeker' end,
         p.full_name,
         p.phone,
         u.email::text
    from public.profiles p
    join auth.users u on u.id = p.id
   where p.id = v_other;
end;
$$;

revoke execute on function public.booking_contact(uuid) from public, anon;
grant execute on function public.booking_contact(uuid) to authenticated, service_role;

comment on function public.booking_contact is
  'Single path to a counterparty''s contact details. Returns nothing until the booking is accepted (PRD TS-1).';

-- ─── Verification decisions ──────────────────────────────────────────────────
-- One transaction: record the decision, move the scholar's level, write the
-- audit row. Splitting these across application code would allow a partial
-- state where a scholar is marked verified with no record of who decided it.
create or replace function public.decide_verification(
  p_request_id uuid,
  p_decision   text,           -- 'approve' | 'reject' | 'request_info'
  p_reason     text default null,
  p_reason_code text default null,
  p_notes      text default null
)
returns public.verification_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor   uuid := (select auth.uid());
  v_request public.verification_requests%rowtype;
  v_level   public.verification_level;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  select * into v_request
    from public.verification_requests r
   where r.id = p_request_id
   for update;

  if v_request.id is null then
    raise exception 'verification request not found' using errcode = 'P0002';
  end if;

  if v_request.status not in ('pending', 'info_requested') then
    raise exception 'this request has already been decided' using errcode = '23514';
  end if;

  -- Nobody adjudicates their own credentials. Enforced here rather than in the
  -- admin UI, because the UI is not what an attacker would use.
  if v_request.scholar_id = v_actor then
    raise exception 'a scholar cannot decide their own verification'
      using errcode = '42501';
  end if;

  if p_decision = 'approve' then
    v_level := v_request.requested_level;

    update public.verification_requests
       set status = 'approved', reviewed_by = v_actor, reviewed_at = now(),
           decision_reason = p_reason, reviewer_notes = p_notes
     where id = p_request_id
     returning * into v_request;

    update public.scholars
       set verification_level = v_level, verified_at = now()
     where id = v_request.scholar_id;

  elsif p_decision = 'reject' then
    if p_reason_code is null then
      raise exception 'a rejection needs a reason code' using errcode = '23514';
    end if;

    update public.verification_requests
       set status = 'rejected', reviewed_by = v_actor, reviewed_at = now(),
           decision_reason = p_reason, reason_code = p_reason_code,
           reviewer_notes = p_notes
     where id = p_request_id
     returning * into v_request;

    -- A rejection does NOT downgrade an existing level. Someone already
    -- document_verified who submits a fresh certificate and is refused should
    -- not silently lose the standing they had.

  elsif p_decision = 'request_info' then
    update public.verification_requests
       set status = 'info_requested', reviewed_by = v_actor, reviewed_at = now(),
           decision_reason = p_reason, reviewer_notes = p_notes
     where id = p_request_id
     returning * into v_request;

  else
    raise exception 'unknown decision: %', p_decision using errcode = '22023';
  end if;

  insert into public.audit_log (actor_id, action, subject_type, subject_id, after)
  values (
    v_actor,
    'verification.' || p_decision,
    'verification_request',
    p_request_id::text,
    jsonb_build_object(
      'scholar_id', v_request.scholar_id,
      'status', v_request.status,
      'reason_code', v_request.reason_code
    )
  );

  return v_request;
end;
$$;

revoke execute on function public.decide_verification(uuid, text, text, text, text)
  from public, anon;
grant execute on function public.decide_verification(uuid, text, text, text, text)
  to authenticated, service_role;

-- ─── Queue view for staff ────────────────────────────────────────────────────
-- Surfaces the signals an adjudicator would otherwise have to hunt for
-- (docs/10 §3): account age, document count, and whether the claimed
-- institution is one we already know.
create or replace function public.verification_queue()
returns table (
  request_id       uuid,
  scholar_id       uuid,
  slug             text,
  full_name        text,
  requested_level  public.verification_level,
  current_level    public.verification_level,
  status           public.verification_status,
  submitted_at     timestamptz,
  document_count   bigint,
  account_age_days int,
  known_institution boolean,
  hours_waiting    numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.scholar_id, s.slug, p.full_name,
         r.requested_level, s.verification_level, r.status, r.submitted_at,
         (select count(*) from public.verification_request_documents d
           where d.request_id = r.id),
         extract(day from now() - p.created_at)::int,
         exists (
           select 1 from public.scholar_institutions si
             join public.institutions i on i.id = si.institution_id
            where si.scholar_id = s.id and i.is_verified
         ),
         round(extract(epoch from now() - r.submitted_at) / 3600.0, 1)
    from public.verification_requests r
    join public.scholars s on s.id = r.scholar_id
    join public.profiles p on p.id = s.id
   where public.is_staff()
     and r.status in ('pending', 'info_requested')
   order by r.submitted_at;
$$;

revoke execute on function public.verification_queue() from public, anon;
grant execute on function public.verification_queue() to authenticated, service_role;
