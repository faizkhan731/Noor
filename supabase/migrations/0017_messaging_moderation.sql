-- ═════════════════════════════════════════════════════════════════════════════
-- 0017 · Messaging, redaction, moderation
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── A conversation per booking ──────────────────────────────────────────────
-- Created with the booking, not on acceptance: a scholar may want to ask a
-- clarifying question before deciding, and that conversation is exactly where
-- redaction matters most.
create or replace function public.create_booking_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conversation uuid;
begin
  insert into public.conversations (booking_id) values (new.id)
  returning id into v_conversation;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_conversation, new.seeker_id), (v_conversation, new.scholar_id);

  return null;
end;
$$;

create trigger bookings_create_conversation
  after insert on public.bookings
  for each row execute function public.create_booking_conversation();

-- ─── Contact redaction (PRD I3) ──────────────────────────────────────────────
-- Strips contact details from message bodies until the booking is accepted.
--
-- HONEST LIMITS, because overstating this would be worse than not having it:
-- pattern matching catches digits, emails and URLs. It does NOT catch a number
-- spelled out in words, split across two messages, or written in Urdu numerals.
-- The point is not to make circumvention impossible — it is to stop the
-- ordinary case, where someone pastes their number out of habit, before the
-- other party has agreed to anything.
--
-- It runs as a BEFORE INSERT trigger rather than in the action layer, because a
-- client-side redactor is one curl away from being bypassed.
create or replace function public.redact_contact_details(p_body text)
returns text
language sql
immutable
set search_path = ''
as $$
  -- ORDER MATTERS. URLs are replaced before digit runs: otherwise the phone
  -- pattern eats the numeric part of "https://wa.me/919876543210" first, and
  -- the URL rule then matches the mangled remainder, producing
  -- "[link hidden] hidden]". Safe either way, but only one of them is legible.
  select regexp_replace(
    regexp_replace(
      regexp_replace(
        -- 1. Email addresses.
        regexp_replace(p_body, '[A-Za-z0-9._%%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[contact hidden]', 'gi'),
        -- 2. Bare URLs, usually a way to hand over a WhatsApp link.
        '((https?://|www\.)\S+)', '[link hidden]', 'gi'
      ),
      -- 3. Seven or more digits, however spaced or punctuated. Catches
      --    "98765 43210", "+91-9876543210" and "9 8 7 6 5 4 3 2 1 0".
      --    Seven is the floor deliberately: a rate of 15000 and a year of 2016
      --    must survive untouched, or the feature is unusable.
      '(\+?\d[\d\s().-]{6,}\d)', '[contact hidden]', 'g'
    ),
    -- 4. Explicit handles.
    '(@[A-Za-z0-9._]{3,})', '[contact hidden]', 'g'
  );
$$;

create or replace function public.enforce_message_redaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_unlocked timestamptz;
  v_clean    text;
begin
  select b.contact_unlocked_at into v_unlocked
    from public.conversations c
    join public.bookings b on b.id = c.booking_id
   where c.id = new.conversation_id;

  -- Once the booking is accepted both parties already have each other's
  -- details, so redacting would only be theatre.
  if v_unlocked is not null then
    new.redacted := false;
    return new;
  end if;

  v_clean := public.redact_contact_details(new.body);
  new.redacted := v_clean is distinct from new.body;
  new.body := v_clean;

  return new;
end;
$$;

create trigger messages_redact
  before insert on public.messages
  for each row execute function public.enforce_message_redaction();

-- Keep the conversation's sort key current so an inbox can order by activity
-- without aggregating messages.
create or replace function public.touch_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations set last_message_at = new.created_at
   where id = new.conversation_id;
  return null;
end;
$$;

create trigger messages_touch_conversation
  after insert on public.messages
  for each row execute function public.touch_conversation();

-- ─── Suspension ──────────────────────────────────────────────────────────────
-- Unlists the profile and marks the account in one transaction. Revoking live
-- sessions is done from the server with the admin API immediately afterwards —
-- SQL cannot reach GoTrue's session store.
create or replace function public.suspend_user(
  p_user_id uuid,
  p_reason  text,
  p_suspend boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  if p_user_id = (select auth.uid()) then
    raise exception 'you cannot suspend your own account' using errcode = '42501';
  end if;

  update public.profiles
     set suspended_at = case when p_suspend then now() else null end,
         suspended_reason = case when p_suspend then p_reason else null end
   where id = p_user_id;

  -- A suspended scholar disappears from search immediately. Unsuspending does
  -- NOT auto-relist: coming back is the scholar's decision, not ours.
  if p_suspend then
    update public.scholars set status = 'suspended'
     where id = p_user_id and status = 'listed';
  end if;

  insert into public.audit_log (actor_id, action, subject_type, subject_id, after)
  values (
    (select auth.uid()),
    case when p_suspend then 'user.suspend' else 'user.unsuspend' end,
    'profile', p_user_id::text,
    jsonb_build_object('reason', p_reason)
  );
end;
$$;

revoke execute on function public.suspend_user(uuid, text, boolean) from public, anon;
grant execute on function public.suspend_user(uuid, text, boolean) to authenticated, service_role;

-- ─── Moderation decisions ────────────────────────────────────────────────────
create or replace function public.resolve_report(
  p_report_id  uuid,
  p_status     public.report_status,
  p_resolution text default null
)
returns public.reports
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report public.reports%rowtype;
begin
  select * into v_report from public.reports where id = p_report_id for update;

  if v_report.id is null then
    raise exception 'report not found' using errcode = 'P0002';
  end if;

  -- The safeguarding partition, enforced here as well as in RLS. A moderator
  -- must not be able to touch a child-safety report even by guessing an id
  -- (docs/03 UF-7).
  if v_report.is_safeguarding and not public.is_admin() then
    raise exception 'safeguarding reports are admin-only' using errcode = '42501';
  end if;

  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  update public.reports
     set status = p_status, resolution = p_resolution,
         handled_by = (select auth.uid()), handled_at = now()
   where id = p_report_id
   returning * into v_report;

  insert into public.audit_log (actor_id, action, subject_type, subject_id, after)
  values ((select auth.uid()), 'report.' || p_status::text, 'report', p_report_id::text,
          jsonb_build_object('resolution', p_resolution));

  return v_report;
end;
$$;

revoke execute on function public.resolve_report(uuid, public.report_status, text)
  from public, anon;
grant execute on function public.resolve_report(uuid, public.report_status, text)
  to authenticated, service_role;

-- ─── Reviews stay honest ─────────────────────────────────────────────────────
-- A scholar may add exactly one reply and may never touch the rating or body.
-- The RLS policy already limits which ROWS they can update; this limits which
-- COLUMNS, which RLS cannot express.
create or replace function public.protect_review_content()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_staff() then
    return new;   -- moderators may hide a review
  end if;

  if (select auth.uid()) = new.scholar_id and (select auth.uid()) <> new.author_id then
    if new.rating is distinct from old.rating
       or new.body is distinct from old.body
       or new.title is distinct from old.title
       or new.knowledge is distinct from old.knowledge
       or new.punctuality is distinct from old.punctuality
       or new.communication is distinct from old.communication
       or new.conduct is distinct from old.conduct
       or new.is_hidden is distinct from old.is_hidden
    then
      raise exception 'a scholar may only add a reply to a review'
        using errcode = '42501';
    end if;

    if old.scholar_reply is not null and new.scholar_reply is distinct from old.scholar_reply then
      raise exception 'a reply can only be written once' using errcode = '42501';
    end if;

    if new.scholar_reply is not null and new.replied_at is null then
      new.replied_at := now();
    end if;
  end if;

  return new;
end;
$$;

create trigger reviews_protect_content
  before update on public.reviews
  for each row execute function public.protect_review_content();

-- ─── Unread counts ───────────────────────────────────────────────────────────
create index if not exists messages_unread_ix
  on public.messages (conversation_id, created_at desc, sender_id);
