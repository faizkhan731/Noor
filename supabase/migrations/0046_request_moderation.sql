-- ═════════════════════════════════════════════════════════════════════════════
-- 0046 · Request moderation, and an audit trail that says what changed
-- Source of truth: docs/04-data-model.md §15.7 and §17.2, docs/10-dashboard-flows.md §3
--
-- ── 1. A request-board post could not be reported or taken down ──────────────
--
-- `reports.subject_type` (0005) listed scholar, review, message, booking and
-- profile. A request is broadcast to every matching teacher on the platform —
-- the widest audience any user-written text has here — and it was the one thing
-- nobody could report, and staff could not remove: `requests_owner_all` lets
-- staff SELECT but its WITH CHECK is owner-only, so a staff UPDATE fails, and
-- `/admin/requests` said "read-only — takedowns go through moderation" about a
-- moderation path that did not exist.
--
-- A takedown is `requests.removed_at`, orthogonal to `status`. Folding it into
-- the status enum would have made restore lossy (open? paused? expired?) and
-- every status check in the seeker's own UI conditional on a moderator's
-- decision. Instead:
--
--   * the board (`browse_requests`, `request_detail`) skips a removed request;
--   * `enforce_application_safeguarding()` refuses an application to one —
--     23514, the same "no longer open" a closed request gets, so a scholar
--     learns nothing about why;
--   * `notify_matching_scholars()` does not fan a removed request out if its
--     owner re-opens it;
--   * `protect_request_moderation()` refuses any change to `removed_at` that did
--     not come through `moderate_request()` — the owner has UPDATE on the row
--     (`requests_owner_all`), and RLS restricts rows, not columns.
--
-- The REASON is not stored on the row. The owner reads every column of their
-- own request; a moderator's note ("third time this account has posted this")
-- is not something to hand the person it is about, and a reason copied from a
-- safeguarding report would leak the partition to the very person reported.
-- The reason lives in the audit row, where the partition below governs it.
--
-- ── 2. The audit filter matched on a prefix only ──────────────────────────────
--
-- `read_audit_log(p_action => 'report')` matched `report.actioned` but not
-- `moderation.report`, so "who raised reports this week" returned nothing —
-- and the empty-state link on `/admin/reports` is `?action=report`. The filter
-- now matches the start of ANY dot-separated segment, case-insensitively
-- (`hidereview` finds `moderation.hideReview`; the old reader lower-cased the
-- needle and not the haystack, so a camelCase action could never be found by
-- its own name). The partition predicates are untouched and still ANDed in, so
-- a wider match cannot surface a row a moderator could not already see.
--
-- ── 3. Hiding and restoring a review wrote identical rows ─────────────────────
--
-- `moderation.hideReview` was one createAction row for both directions, with no
-- payload: the trail could not say whether a review was hidden or restored.
-- `moderate_review()` does the update and writes `review.hide` /
-- `review.restore` with a real before/after (`is_hidden` false → true) and the
-- reason, in one transaction — the shape `suspend_user()` already has.
--
-- ── 4. A moderation row tied to a safeguarding report is admin-only ───────────
--
-- Both new writers accept the report they act on, and record it as
-- `after.report_id`. `read_audit_log()` shows a moderator such a row only if
-- that id resolves to a NON-safeguarding report — the same positive, fail-closed
-- test 0043 applies to `report` subjects — so an admin taking a request down
-- over a child-safety report does not tell every moderator so.
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── 1a. `request` is a reportable subject ───────────────────────────────────
alter table public.reports drop constraint reports_subject_type_check;
alter table public.reports
  add constraint reports_subject_type_check
  check (subject_type in ('scholar', 'review', 'message', 'booking', 'profile', 'request'));

-- ─── 1b. The takedown marker ─────────────────────────────────────────────────
alter table public.requests add column removed_at timestamptz;

comment on column public.requests.removed_at is
  'Set when staff take the request off the board (moderate_request(), 0046). '
  'Orthogonal to status, so a restore is lossless. Only moderate_request() may '
  'change it; the reason is in audit_log, not here, because the owner reads '
  'every column of this row.';

-- Only `moderate_request()` may move `removed_at`. It sets a transaction-local
-- flag before its UPDATE; nothing a client can call sets that flag (PostgREST
-- exposes `public` functions only, and `request.*` is the only namespace it
-- writes GUCs into).
create or replace function public.protect_request_moderation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('noor.moderating_request', true), '') = 'on' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.removed_at is not null then
      raise exception 'removed_at is set by moderation only' using errcode = '42501';
    end if;
  elsif new.removed_at is distinct from old.removed_at then
    raise exception 'removed_at is set by moderation only' using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger requests_protect_moderation
  before insert or update on public.requests
  for each row execute function public.protect_request_moderation();

-- ─── 1c. The board skips a removed request ───────────────────────────────────
-- Bodies identical to 0032 but for `r.removed_at is null`.
create or replace function public.browse_requests(
  p_q          text default null,
  p_city       text default null,
  p_state      text default null,
  p_services   text[] default null,
  p_mode       public.teaching_mode default null,
  p_times      public.time_of_day[] default null,
  p_audience   public.request_audience default null,
  p_limit      int default 12,
  p_offset     int default 0
)
returns setof public.request_card
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  return query
  with matched as (
    select r.id, r.created_at, count(*) over () as total_count
      from public.requests r
      left join public.cities  ci on ci.id = r.city_id
      left join public.states  st on st.id = r.state_id
     where r.status = 'open'
       and r.removed_at is null
       and r.expires_at > now()
       and (p_q is null or r.title ilike '%' || p_q || '%')
       and (p_city  is null or ci.slug = p_city)
       and (p_state is null or st.slug = p_state)
       and (p_mode is null or r.mode = p_mode)
       and (p_audience is null or r.audience = p_audience)
       and (p_times is null or r.times = '{}' or r.times && p_times)
       and (
         p_services is null
         or exists (
           select 1 from public.request_services rs
             join public.services sv on sv.id = rs.service_id
            where rs.request_id = r.id and sv.slug = any (p_services)
         )
       )
     order by r.created_at desc
     limit greatest(p_limit, 0)
    offset greatest(p_offset, 0)
  )
  select r.id,
         r.reference,
         r.title,
         r.audience,
         r.mode,
         r.times,
         r.desired_titles,
         r.learner_count,
         r.learner_gender,
         ci.name,
         st.name,
         co.name,
         r.budget_min_minor,
         r.budget_max_minor,
         r.budget_currency,
         r.budget_period,
         r.notes,
         coalesce(sv.slugs, '{}'),
         coalesce(sv.names, '{}'),
         r.application_count,
         exists (
           select 1 from public.request_applications ra
            where ra.request_id = r.id
              and ra.scholar_id = v_me
              and ra.status <> 'withdrawn'
         ),
         r.created_at,
         r.expires_at,
         m.total_count
    from matched m
    join public.requests r  on r.id = m.id
    left join public.cities    ci on ci.id = r.city_id
    left join public.states    st on st.id = r.state_id
    left join public.countries co on co.id = r.country_id
    left join lateral (
      select array_agg(s.slug order by s.sort_order) as slugs,
             array_agg(s.name order by s.sort_order) as names
        from public.request_services rs
        join public.services s on s.id = rs.service_id
       where rs.request_id = r.id
    ) sv on true
   order by m.created_at desc;
end;
$$;

create or replace function public.request_detail(p_id uuid)
returns public.request_card
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_card public.request_card;
begin
  select r.id, r.reference, r.title, r.audience, r.mode, r.times, r.desired_titles,
         r.learner_count, r.learner_gender,
         ci.name, st.name, co.name,
         r.budget_min_minor, r.budget_max_minor, r.budget_currency, r.budget_period,
         r.notes,
         coalesce(sv.slugs, '{}'), coalesce(sv.names, '{}'),
         r.application_count,
         exists (
           select 1 from public.request_applications ra
            where ra.request_id = r.id
              and ra.scholar_id = auth.uid()
              and ra.status <> 'withdrawn'
         ),
         r.created_at, r.expires_at, 1::bigint
    into v_card
    from public.requests r
    left join public.cities    ci on ci.id = r.city_id
    left join public.states    st on st.id = r.state_id
    left join public.countries co on co.id = r.country_id
    left join lateral (
      select array_agg(s.slug order by s.sort_order) as slugs,
             array_agg(s.name order by s.sort_order) as names
        from public.request_services rs
        join public.services s on s.id = rs.service_id
       where rs.request_id = r.id
    ) sv on true
   where r.id = p_id
     and r.status = 'open'
     and r.removed_at is null
     and r.expires_at > now();

  return v_card;
end;
$$;

-- ─── 1d. No application to a removed request ─────────────────────────────────
create or replace function public.enforce_application_safeguarding()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_audience public.request_audience;
  v_status   public.request_status;
  v_removed  timestamptz;
  v_level    public.verification_level;
begin
  select r.audience, r.status, r.removed_at into v_audience, v_status, v_removed
    from public.requests r where r.id = new.request_id;

  -- A removed request reads exactly like a closed one. The applicant is not told
  -- that moderation was involved; the owner is (in their own dashboard).
  if v_status is distinct from 'open' or v_removed is not null then
    raise exception 'that request is no longer open' using errcode = '23514';
  end if;

  if v_audience = 'children' then
    select s.verification_level into v_level
      from public.scholars s where s.id = new.scholar_id;

    if v_level < 'document_verified' then
      raise exception
        'Sanad document verification is required before applying to teach children'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

-- ─── 1e. A removed request is not fanned out if its owner re-opens it ────────
create or replace function public.notify_matching_scholars()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status <> 'open' or new.removed_at is not null then
    return null;
  end if;

  insert into public.notifications (user_id, kind, title, body, url, data)
  select s.id,
         'system',
         'A new request matches your profile',
         new.title,
         '/dashboard/opportunities/' || new.id::text,
         jsonb_build_object('requestId', new.id)
    from public.scholars s
   where s.status = 'listed'
     and (
       (new.mode = 'online'  and s.teaches_online)
       or (new.mode = 'offline' and s.teaches_offline
           and (s.city_id = new.city_id or s.can_relocate))
     )
     and (
       new.learner_gender is null
       or s.teaches_gender = 'both'
       or s.teaches_gender = new.learner_gender
     )
     and (new.audience <> 'children' or s.verification_level >= 'document_verified')
     and exists (
       select 1
         from public.request_services rs
         join public.scholar_services ss
           on ss.service_id = rs.service_id and ss.is_active
        where rs.request_id = new.id
          and ss.scholar_id = s.id
     )
   order by s.verification_level desc, s.rating_avg desc, s.completion_score desc
   limit 40;

  return null;
end;
$$;

-- ─── 1f. Take a request down, or put it back ─────────────────────────────────
-- SECURITY DEFINER because staff cannot UPDATE `requests` under RLS (the WITH
-- CHECK is owner-only, deliberately) and because `audit_log` has no client
-- grant. Staffness is therefore checked here, explicitly, first.
create or replace function public.moderate_request(
  p_request_id uuid,
  p_remove     boolean,
  p_reason     text default null,
  p_report_id  uuid default null
)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_me      uuid := auth.uid();
  v_admin   boolean := public.is_admin();
  v_req     public.requests%rowtype;
  v_report  public.reports%rowtype;
  v_reason  text := nullif(btrim(coalesce(p_reason, '')), '');
  v_last    uuid;
  v_removed timestamptz;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  -- The report this decision answers, if any. It must be about THIS request,
  -- and a safeguarding one is admin-only here exactly as in resolve_report().
  if p_report_id is not null then
    select * into v_report from public.reports where id = p_report_id;
    if v_report.id is null
       or v_report.subject_type <> 'request'
       or v_report.subject_id <> p_request_id::text then
      raise exception 'that report is not about this request' using errcode = '22023';
    end if;
    if v_report.is_safeguarding and not v_admin then
      raise exception 'safeguarding reports are admin-only' using errcode = '42501';
    end if;
    -- A decision from the queue may arrive without a note; the report's own
    -- category is then the recorded reason.
    v_reason := coalesce(v_reason, 'Report: ' || replace(v_report.reason, '_', ' '));
  end if;

  if p_remove and (v_reason is null or length(v_reason) < 3) then
    raise exception 'a reason is required to take a request down' using errcode = '22023';
  end if;

  select * into v_req from public.requests where id = p_request_id for update;
  if v_req.id is null then
    raise exception 'request not found' using errcode = 'P0002';
  end if;

  -- Idempotent: re-asserting the current state changes nothing and records
  -- nothing, so a double click cannot write two rows or two notifications.
  if p_remove = (v_req.removed_at is not null) then
    return v_req.removed_at;
  end if;

  -- An admin's takedown is reversed by an admin. The moderator is not told why —
  -- the takedown may answer a safeguarding report they cannot see — only that
  -- it is above their level, which is true of every admin takedown.
  if not p_remove and not v_admin then
    select a.actor_id into v_last
      from public.audit_log a
     where a.subject_type = 'request'
       and a.subject_id = p_request_id::text
       and a.action = 'request.remove'
     order by a.id desc
     limit 1;
    if v_last is not null and exists (
      select 1 from public.user_roles ur where ur.user_id = v_last and ur.role = 'admin'
    ) then
      raise exception 'an admin took this request down, so only an admin can restore it'
        using errcode = '42501';
    end if;
  end if;

  perform set_config('noor.moderating_request', 'on', true);
  update public.requests
     set removed_at = case when p_remove then now() else null end
   where id = p_request_id
  returning removed_at into v_removed;
  perform set_config('noor.moderating_request', '', true);

  insert into public.audit_log (actor_id, action, subject_type, subject_id, before, after)
  values (
    v_me,
    case when p_remove then 'request.remove' else 'request.restore' end,
    'request',
    p_request_id::text,
    jsonb_build_object('removed', v_req.removed_at is not null, 'status', v_req.status),
    jsonb_build_object('removed', p_remove, 'reason', v_reason, 'report_id', p_report_id)
      - case when p_report_id is null then 'report_id' else '' end
  );

  -- The owner is told, in neutral words, and never the reason (see the header).
  insert into public.notifications (user_id, kind, title, body, url, data)
  values (
    v_req.seeker_id,
    'system',
    case when p_remove then 'Your request was taken off the board'
         else 'Your request is back on the board' end,
    case when p_remove
      then 'Teachers can no longer see “' || v_req.title || '” or reply to it. '
           || 'If you think this is a mistake, contact us.'
      else 'Teachers can see “' || v_req.title || '” again.' end,
    '/dashboard/my-requests/' || p_request_id::text,
    jsonb_build_object('requestId', p_request_id, 'moderation', true)
  );

  -- Teachers who are still waiting on it learn that it is gone, once, without a
  -- reason — the same thing a closed request tells them. Their applications are
  -- left exactly as they were, so a restore loses nothing.
  if p_remove then
    insert into public.notifications (user_id, kind, title, body, url, data)
    select ra.scholar_id,
           'system',
           'A request you replied to is no longer available',
           '“' || v_req.title || '” has been taken off the board. You do not need to do anything.',
           '/dashboard/applications',
           jsonb_build_object('requestId', p_request_id, 'applicationId', ra.id)
      from public.request_applications ra
     where ra.request_id = p_request_id
       and ra.status in ('sent', 'shortlisted');
  end if;

  return v_removed;
end;
$$;

comment on function public.moderate_request(uuid, boolean, text, uuid) is
  'Take a request off the board (p_remove) or put it back. Staff only; a '
  'safeguarding report is admin-only; an admin takedown is reversed by an admin. '
  'Writes request.remove / request.restore with before/after and the reason, '
  'and notifies the owner (and, on removal, waiting applicants) without the '
  'reason. See migration 0046.';

revoke execute on function public.moderate_request(uuid, boolean, text, uuid) from public, anon;
grant execute on function public.moderate_request(uuid, boolean, text, uuid) to authenticated;

-- ─── 1g. The scholar's own applications say when a request was removed ───────
-- The return type gains `removed`; it still cannot carry seeker_id, phone,
-- email or address. Return types cannot be altered in place.
drop function public.my_application_requests();

create function public.my_application_requests()
returns table (
  application_id uuid,
  request_id     uuid,
  title          text,
  reference      text,
  status         public.request_status,
  removed        boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select ra.id, r.id, r.title, r.reference, r.status, r.removed_at is not null
    from public.request_applications ra
    join public.requests r on r.id = ra.request_id
   where ra.scholar_id = auth.uid();
$$;

comment on function public.my_application_requests() is
  'Titles of the requests the calling scholar has applied to, and whether each '
  'was taken off the board. SECURITY DEFINER because `requests` is '
  'owner-read-only; the return type deliberately cannot carry seeker_id, phone, '
  'email or address. See migrations 0034, 0046 and PRD TS-1.';

revoke execute on function public.my_application_requests() from public, anon;
grant execute on function public.my_application_requests() to authenticated;

-- ─── 3. Hide or restore a review, with a before/after ────────────────────────
create or replace function public.moderate_review(
  p_review_id uuid,
  p_hidden    boolean,
  p_reason    text default null,
  p_report_id uuid default null
)
returns table (scholar_id uuid, slug text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_me     uuid := auth.uid();
  v_review public.reviews%rowtype;
  v_report public.reports%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  if p_report_id is not null then
    select * into v_report from public.reports r where r.id = p_report_id;
    if v_report.id is null
       or v_report.subject_type <> 'review'
       or v_report.subject_id <> p_review_id::text then
      raise exception 'that report is not about this review' using errcode = '22023';
    end if;
    if v_report.is_safeguarding and not public.is_admin() then
      raise exception 'safeguarding reports are admin-only' using errcode = '42501';
    end if;
  end if;

  select * into v_review from public.reviews rv where rv.id = p_review_id for update;
  if v_review.id is null then
    raise exception 'review not found' using errcode = 'P0002';
  end if;

  if v_review.is_hidden is distinct from p_hidden then
    update public.reviews rv
       set is_hidden = p_hidden,
           -- `hidden_reason` is readable by every moderator on /admin/reviews.
           -- The caller passes no reason for a safeguarding report, so the
           -- generic text is what lands here (docs/10 §3 Moderation).
           hidden_reason = case when p_hidden then coalesce(v_reason, 'Hidden by moderation') end
     where rv.id = p_review_id;

    insert into public.audit_log (actor_id, action, subject_type, subject_id, before, after)
    values (
      v_me,
      case when p_hidden then 'review.hide' else 'review.restore' end,
      'review',
      p_review_id::text,
      jsonb_build_object('is_hidden', v_review.is_hidden),
      jsonb_build_object('is_hidden', p_hidden, 'reason', v_reason, 'report_id', p_report_id)
        - case when p_report_id is null then 'report_id' else '' end
    );
  end if;

  return query
    select s.id, s.slug from public.scholars s where s.id = v_review.scholar_id;
end;
$$;

comment on function public.moderate_review(uuid, boolean, text, uuid) is
  'Hide or restore a review. Staff only; a safeguarding report is admin-only. '
  'Writes review.hide / review.restore with is_hidden before/after and the '
  'reason. Idempotent: re-asserting the current state writes nothing. Returns '
  'the scholar id and slug so the caller can invalidate the profile cache. '
  'See migration 0046.';

revoke execute on function public.moderate_review(uuid, boolean, text, uuid) from public, anon;
grant execute on function public.moderate_review(uuid, boolean, text, uuid) to authenticated;

-- ─── 2 + 4. The reader ───────────────────────────────────────────────────────
-- Same signature, return type, gate and redaction as 0043. Changed: the action
-- filter matches the start of any dot segment, case-insensitively; and a row
-- carrying `after.report_id` is partitioned like a `report` row.
create or replace function public.read_audit_log(
  p_action       text        default null,
  p_actor_id     uuid        default null,
  p_subject_type text        default null,
  p_subject_id   text        default null,
  p_since        timestamptz default null,
  p_before_id    bigint      default null,
  p_limit        int         default 50
)
returns table (
  id           bigint,
  created_at   timestamptz,
  action       text,
  actor_id     uuid,
  actor_name   text,
  subject_type text,
  subject_id   text,
  before       jsonb,
  after        jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_admin  boolean;
  -- Lower-cased and trimmed once. `position()` is a literal match, so a `%` or
  -- `_` in the needle means itself rather than a wildcard.
  v_needle text := nullif(lower(btrim(coalesce(p_action, ''))), '');
begin
  if not public.is_staff() then
    raise exception 'audit log is staff only' using errcode = '42501';
  end if;

  v_admin := public.is_admin();

  return query
  select a.id,
         a.created_at,
         a.action,
         a.actor_id,
         coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(p.full_name), '')) as actor_name,
         a.subject_type,
         a.subject_id,
         public.audit_payload_visible(a.before) as before,
         public.audit_payload_visible(a.after)  as after
    from public.audit_log a
    left join public.profiles p on p.id = a.actor_id
   where (v_needle is null
          or starts_with(lower(a.action), v_needle)
          or position('.' || v_needle in lower(a.action)) > 0)
     and (p_actor_id is null     or a.actor_id = p_actor_id)
     and (p_since is null        or a.created_at >= p_since)
     and (p_before_id is null    or a.id < p_before_id)
     -- ── The subject filter (unchanged from 0043) ───────────────────────────
     and (
       case
         when p_subject_type = 'scholar' then (
              (a.subject_type = 'scholar'
                and (p_subject_id is null or a.subject_id = p_subject_id))
           or (a.subject_type = 'profile'
                and (p_subject_id is null or a.subject_id = p_subject_id)
                and exists (select 1 from public.scholars s where s.id::text = a.subject_id))
           or (a.subject_type = 'verification_request'
                and (p_subject_id is null
                     or a.after ->> 'scholar_id' = p_subject_id
                     or exists (select 1 from public.verification_requests vr
                                 where vr.id::text = a.subject_id
                                   and vr.scholar_id::text = p_subject_id)))
           or (a.subject_type is null
                and starts_with(a.action, 'onboarding.')
                and (p_subject_id is null or a.actor_id::text = p_subject_id))
         )
         else (
               (p_subject_type is null or a.subject_type = p_subject_type)
           and (p_subject_id is null   or a.subject_id = p_subject_id)
         )
       end
     )
     -- ── The safeguarding partition ──────────────────────────────────────────
     and (
       v_admin
       or (
         not (a.subject_type is null
              and a.action = any (public.audit_admin_only_actions()))
         and (a.subject_type is distinct from 'report'
              or exists (select 1 from public.reports r
                          where r.id::text = a.subject_id
                            and not r.is_safeguarding))
         and (a.subject_type is distinct from 'contact_message'
              or exists (select 1 from public.contact_messages m
                          where m.id::text = a.subject_id
                            and m.topic <> 'safeguarding'))
         -- New in 0046: a decision taken on a report (a takedown, a hidden
         -- review) names it in `after.report_id`. Shown to a moderator only if
         -- that report is positively non-safeguarding; fails closed.
         and (a.after ->> 'report_id' is null
              or exists (select 1 from public.reports r
                          where r.id::text = a.after ->> 'report_id'
                            and not r.is_safeguarding))
       )
     )
   order by a.id desc
   limit greatest(1, least(coalesce(p_limit, 50), 200));
end;
$$;

comment on function public.read_audit_log(text, uuid, text, text, timestamptz, bigint, int) is
  'The only read path to audit_log. SECURITY DEFINER because the table has no policy '
  'and no client grant, and it stays that way. Staff only. p_action matches the start '
  'of any dot-separated segment, case-insensitively (0046). Rows concerning a '
  'safeguarding report or message — by subject, by after.report_id (0046), or '
  'subject-less rows of audit_admin_only_actions() — are admin only, and a moderator '
  'sees such a row only if it resolves to a non-safeguarding one. p_subject_type = '
  '''scholar'' is a teacher''s whole trail. The result cannot express ip or '
  'user_agent; payloads pass through audit_payload_visible(). See migrations 0037, '
  '0043, 0046 and docs/04 §17.';

revoke execute on function
  public.read_audit_log(text, uuid, text, text, timestamptz, bigint, int)
  from public, anon;
grant execute on function
  public.read_audit_log(text, uuid, text, text, timestamptz, bigint, int)
  to authenticated;
