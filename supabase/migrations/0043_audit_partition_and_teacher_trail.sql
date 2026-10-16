-- ═════════════════════════════════════════════════════════════════════════════
-- 0043 · The audit trail: a partition that holds for every row, and a teacher's trail
-- Source of truth: docs/04-data-model.md §17
--
-- Two defects in `read_audit_log()` (0037), both measured against the live trail.
--
-- ── 1. Moderators could learn of safeguarding reports from subject-less rows ──
--
-- 0037 hid a row from a moderator when its subject was a safeguarding report,
-- resolved by joining `reports`. That covers the row `resolve_report()` writes. It
-- did not cover the rows `createAction({ audit: true })` wrote *beside* it, which
-- carried an actor and an action name and **no subject at all**:
--
--   * `moderation.report` — actor = the reporter. Every moderator could read
--     "Seeker X — moderation.report — 14:02" for a child-safety report they are
--     not allowed to know exists, and so learn who raised it and when.
--   * `moderation.resolve` — actor = the admin who resolved it, a second copy of
--     the decision `resolve_report()` had already filed under `report`.
--   * `contact.resolve` — the same shape for the contact inbox, whose
--     `safeguarding` topic is admin-only under 0035's policies; and
--     `contact.submit`, whose actor is the signed-in sender, if any.
--
-- A row with no subject cannot be joined to the partition, so the only choices
-- for one are "everyone" or "admins". The fix is in both layers:
--
--   * **The writers** (application, same change): those actions now name their
--     subject (`report` / `contact_message`), and the actions whose definer
--     function already writes the row (`resolve_report`, `suspend_user`,
--     `decide_verification`) no longer write a second, subject-less one.
--   * **The reader** (here): rows with a partitionable subject are shown to a
--     moderator only if the subject is *positively* on the moderator's side of the
--     partition — the join must find a non-safeguarding row. 0037 asked the
--     opposite question ("is there a safeguarding row?"), which fails open for a
--     subject that no longer resolves. And the subject-less rows already in the
--     trail from those four actions — which can never be joined to anything — are
--     admin-only by name, through `audit_admin_only_actions()`.
--
-- That last rule matches on action names, which 0037 deliberately avoided for the
-- subject partition. It is the right tool here only because it is a *closed* list
-- describing history: every writer of these actions now supplies a subject, so a
-- new subject-less row of one of them cannot appear, and the list never needs to
-- grow. A future action that touches partitioned data must name its subject
-- (`createAction`'s `AuditSpec`), and is then partitioned by the join.
--
-- ── 2. A teacher's History link showed an empty trail ─────────────────────────
--
-- `/admin/scholars` linked each teacher to `?subject=scholar&subjectId=<id>`. The
-- trail files almost nothing under `scholar`: approvals and rejections are under
-- `verification_request` (with the scholar id in `after`), suspensions under
-- `profile`, listing changes are subject-less rows whose actor is the teacher, and
-- only document expiry uses `scholar`. So the link showed one kind of event out of
-- four, and usually none.
--
-- `p_subject_type = 'scholar'` is therefore read as "this teacher", spanning the
-- four places a teacher's history is filed. The signature is unchanged, so the
-- grants from 0037 carry over untouched and no caller has to change.
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── Subject-less actions that can only be shown to an admin ─────────────────
-- A function rather than an inline literal so a test can assert on the list, the
-- same arrangement as `audit_redacted_keys()`.
create or replace function public.audit_admin_only_actions()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'moderation.report',    -- actor = the reporter
    'moderation.resolve',   -- actor = the resolver; duplicate of resolve_report()'s row
    'contact.submit',       -- actor = the signed-in sender of any topic
    'contact.resolve'       -- actor = the resolver of any topic
  ]::text[];
$$;

comment on function public.audit_admin_only_actions() is
  'Actions whose historical audit rows carry no subject and may concern a '
  'safeguarding report or message. read_audit_log() shows a subject-less row of '
  'one of these to admins only. Closed list: every current writer names its '
  'subject. See migration 0043.';

revoke execute on function public.audit_admin_only_actions() from public, anon;

-- ─── The reader ──────────────────────────────────────────────────────────────
-- Same signature, same return type, same gate, same redaction as 0037. Changed:
-- the partition predicate, and what `p_subject_type = 'scholar'` matches.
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
  -- Evaluated once, not per row.
  v_admin boolean;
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
   where (p_action is null       or starts_with(a.action, lower(btrim(p_action))))
     and (p_actor_id is null     or a.actor_id = p_actor_id)
     and (p_since is null        or a.created_at >= p_since)
     and (p_before_id is null    or a.id < p_before_id)
     -- ── The subject filter ──────────────────────────────────────────────────
     and (
       case
         -- "A teacher": every place a teacher's history is filed. With an id, that
         -- teacher; without one, every teacher.
         when p_subject_type = 'scholar' then (
              -- document expiry (0020)
              (a.subject_type = 'scholar'
                and (p_subject_id is null or a.subject_id = p_subject_id))
              -- suspension and restore (0036), on the teacher's own profile
           or (a.subject_type = 'profile'
                and (p_subject_id is null or a.subject_id = p_subject_id)
                and exists (select 1 from public.scholars s where s.id::text = a.subject_id))
              -- submission, withdrawal and every decision (0016), filed under the
              -- request. `after.scholar_id` covers the decision rows; the join
              -- covers submit/withdraw, which name only the request.
           or (a.subject_type = 'verification_request'
                and (p_subject_id is null
                     or a.after ->> 'scholar_id' = p_subject_id
                     or exists (select 1 from public.verification_requests vr
                                 where vr.id::text = a.subject_id
                                   and vr.scholar_id::text = p_subject_id)))
              -- listing changes: `onboarding.setListed` is a subject-less row whose
              -- actor is the teacher.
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
     -- An admin sees everything. A moderator sees a row only if nothing about it
     -- can concern a safeguarding report or message. Casts are uuid→text because
     -- `subject_id` is free text ('all', for rate_limit.cleared).
     and (
       v_admin
       or (
         -- Subject-less rows of the actions that touch partitioned data: there is
         -- nothing to join, so they are admin-only by name. See the header.
         not (a.subject_type is null
              and a.action = any (public.audit_admin_only_actions()))
         -- A report row is shown only if it resolves to a NON-safeguarding report.
         -- Fails closed: a subject that no longer resolves is not shown.
         and (a.subject_type is distinct from 'report'
              or exists (select 1 from public.reports r
                          where r.id::text = a.subject_id
                            and not r.is_safeguarding))
         -- The contact inbox has the same partition (0035).
         and (a.subject_type is distinct from 'contact_message'
              or exists (select 1 from public.contact_messages m
                          where m.id::text = a.subject_id
                            and m.topic <> 'safeguarding'))
       )
     )
   order by a.id desc
   limit greatest(1, least(coalesce(p_limit, 50), 200));
end;
$$;

comment on function public.read_audit_log(text, uuid, text, text, timestamptz, bigint, int) is
  'The only read path to audit_log. SECURITY DEFINER because the table has no policy '
  'and no client grant, and it stays that way. Staff only. Rows concerning a '
  'safeguarding report or message — by subject, or subject-less rows of '
  'audit_admin_only_actions() — are admin only, and a moderator sees a report or '
  'contact row only if it resolves to a non-safeguarding one. p_subject_type = '
  '''scholar'' is a teacher''s whole trail: expiry, suspension, verification and '
  'listing changes. The result cannot express ip or user_agent; payloads pass '
  'through audit_payload_visible(). See migrations 0037, 0043 and docs/04 §17.';

-- Grants: unchanged from 0037 — `create or replace` with the same signature keeps
-- them — restated so a reader does not have to go back a file.
revoke execute on function
  public.read_audit_log(text, uuid, text, text, timestamptz, bigint, int)
  from public, anon;
grant execute on function
  public.read_audit_log(text, uuid, text, text, timestamptz, bigint, int)
  to authenticated;
