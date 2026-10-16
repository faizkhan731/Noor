-- ═════════════════════════════════════════════════════════════════════════════
-- 0037 · Reading the audit trail
-- Source of truth: docs/04-data-model.md §17
--
-- `docs/02-feature-list.md` F4 — "Immutable decision audit trail (who, when, what
-- evidence)" — is **P0**, scheduled M5. The write half has been right since 0005:
-- `audit_log` has no policy and no grant, so no client role can read it, alter it
-- or delete from it, and `rls_coverage.test.sql` #2 and #9 hold that shut.
--
-- The read half did not exist. **Nobody could read the trail at all** — not an
-- admin, not a moderator, not the on-call engineer through the product. So the
-- immutability guarantee was unobservable, and `docs/12-runbooks.md` §3 step 3
-- ("Check `audit_log` for the window") and §2 step 2 of the safeguarding runbook
-- both assumed a reader that had never been built.
--
-- ── Why a function and not a policy ──────────────────────────────────────────
--
-- A SELECT policy plus a SELECT grant would have been four lines. It would also
-- have traded the immutability property for readability: a table a client role can
-- reach is a table whose grants can be widened by the next migration that adds
-- `update` to a convenient list, and the deny-by-default posture that makes
-- `audit_log` trustworthy is precisely that *no* client role touches it. The
-- append-only guarantee is worth more than the convenience.
--
-- So the trail is read through one `security definer` function, `read_audit_log()`,
-- granted to `authenticated` and gated on `is_staff()` inside. `audit_log` keeps
-- zero policies and zero grants. There is still no client write path of any kind:
-- this migration adds no policy, no grant on the table, and no function that
-- writes to it.
--
-- ── What the return type deliberately cannot express ─────────────────────────
--
-- `ip` and `user_agent`. They are columns on the table and they are **not** in the
-- result. Every other consideration below is about the JSONB payloads; this one is
-- about the two columns that are always populated, because `createAction()` writes
-- them on every audited mutation — including `contact.submit`, which is `public`,
-- so the table holds the addresses of anonymous visitors.
--
-- Staff read the whole of `profiles` under `profiles_select_self`
-- (`id = auth.uid() or is_staff()`), so a name, a phone number or a date of birth
-- is not a new disclosure to them. A raw IP address is: it is nowhere in
-- `profiles`, docs/04 §5 says raw addresses are never stored (which is why
-- `contact_messages` keeps only `ip_hash`), and F4 asks for "who, when, what
-- evidence" — not for the network identity of everyone who ever acted. An
-- incident responder needs the address; an incident responder has psql and the
-- service role, and that path is untouched. The console does not.
--
-- ── The safeguarding partition survives the trail ────────────────────────────
--
-- This is the leak this migration would have shipped if the reader had been the
-- obvious `select * from audit_log`. `resolve_report()` writes
-- `('report.' || status, 'report', <report id>, {resolution})` for **every**
-- report including the safeguarding ones, and `reports_staff_read` /
-- `resolve_report()` both keep those rows away from a `moderator` (docs/03 UF-7).
-- An unfiltered audit reader hands the moderator the id, the timestamp, the
-- handler and the resolution text of every child-safety report on the platform —
-- through a back door, with the front door correctly locked.
--
-- So rows whose subject is a safeguarding report are invisible to a moderator
-- here too, resolved by joining `reports` rather than by matching on the action
-- name: a partition that depended on a string prefix would break the first time
-- somebody wrote a new action name.
--
-- ── Payload redaction, and why it is in SQL ──────────────────────────────────
--
-- `before` / `after` are unconstrained `jsonb`. Today every writer puts only
-- structured scalars there (status, reason_code, verification_level, rows_removed
-- …) and nothing sensitive — verified writer by writer across 0016, 0017, 0020,
-- 0024, 0026 and 0036. But the type permits anything, and the obvious next audit
-- writer is `jsonb_build_object('before', to_jsonb(old_profile_row))`.
--
-- That matters more here than anywhere else in the schema for one specific
-- reason: **`audit_log` is deliberately retained through erasure.** 0024 keeps it
-- and says why, and its own audit row is careful to carry no personal data
-- because "recording what was erased would defeat the erasure". A payload holding
-- `phone` or `date_of_birth` would sit in the one table `erase_account()` does not
-- touch — a permanent copy of exactly the data the user asked us to destroy. That
-- is a DPDP problem, not a display problem, and no amount of care in a React
-- template fixes it.
--
-- `audit_payload_visible()` therefore redacts in the database, so the value
-- *leaving the function* cannot carry those keys at any nesting depth. The key
-- list is exactly the four columns `AGENTS.md` names under the "cannot express"
-- rule (phone, email, date of birth, address), plus credentials and the two
-- network identifiers the return type already omits. `gender` and `marital_status`
-- are deliberately absent from it: `scholar_public_profile()` publishes both to
-- `anon` on purpose (0030), so redacting them here would claim a sensitivity the
-- rest of the schema does not.
--
-- Redacted keys are replaced with a marker rather than dropped. A silent drop
-- reads as "the payload never had one"; `"phone": "[redacted]"` tells a reader
-- what happened and tells the next audit-writing migration that it put something
-- there it should not have.
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── The redaction key list, as a function so tests can assert on it ─────────
create or replace function public.audit_redacted_keys()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    -- The four `AGENTS.md` names under the "cannot express" rule.
    'phone', 'phone_number', 'mobile',
    'email', 'email_address',
    'date_of_birth', 'dob', 'birth_date',
    'address', 'address_line', 'address_line1', 'address_line2',
    'postal_code', 'postcode', 'pincode',
    -- Credentials. Nothing writes one today; a payload that ever did would be a
    -- secret at rest in the one table erasure does not reach.
    'password', 'encrypted_password', 'secret', 'api_key',
    'token', 'access_token', 'refresh_token', 'otp',
    -- Network identifiers. The result columns omit these; a payload must not
    -- reintroduce them by the side door.
    'ip', 'ip_address', 'ip_hash', 'user_agent'
  ]::text[];
$$;

comment on function public.audit_redacted_keys() is
  'Object keys stripped from audit_log payloads before they leave read_audit_log(). '
  'Exactly the four columns AGENTS.md names under the "cannot express" rule, plus '
  'credentials and network identifiers. See migration 0037.';

-- ─── Recursive redaction ─────────────────────────────────────────────────────
-- plpgsql rather than sql, for two reasons: a `language sql` body cannot reference
-- itself at creation time (it would need a stub-then-replace dance), and the plan
-- cache keeps this on custom plans, which matters because the recursion depth
-- depends entirely on the value.
create or replace function public.audit_payload_visible(p_payload jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_keys text[] := public.audit_redacted_keys();
  v_out  jsonb;
  v_key  text;
  v_val  jsonb;
begin
  if p_payload is null then
    return null;
  end if;

  if jsonb_typeof(p_payload) = 'object' then
    v_out := '{}'::jsonb;
    for v_key, v_val in select key, value from jsonb_each(p_payload) loop
      if lower(v_key) = any (v_keys) then
        v_out := v_out || jsonb_build_object(v_key, '[redacted]');
      else
        v_out := v_out || jsonb_build_object(v_key, public.audit_payload_visible(v_val));
      end if;
    end loop;
    return v_out;
  end if;

  if jsonb_typeof(p_payload) = 'array' then
    -- `coalesce` because jsonb_agg over an empty array returns NULL, and an empty
    -- list must stay an empty list rather than becoming a missing value.
    select coalesce(jsonb_agg(public.audit_payload_visible(e.value) order by e.ord), '[]'::jsonb)
      into v_out
      from jsonb_array_elements(p_payload) with ordinality as e(value, ord);
    return v_out;
  end if;

  -- Scalars pass through. A bare string cannot be matched against a key list, and
  -- guessing at the content of one would redact real reason codes.
  return p_payload;
end;
$$;

comment on function public.audit_payload_visible(jsonb) is
  'Recursively replaces the values of audit_redacted_keys() with "[redacted]" at '
  'every nesting depth. Applied inside read_audit_log() so the redaction is a '
  'property of the database rather than of a template. See migration 0037.';

-- ─── The reader ──────────────────────────────────────────────────────────────
-- `language plpgsql`, not `language sql`, and not for style. A `security definer`
-- SQL function is never inlined, so it is planned once with its arguments as
-- placeholders; with seven `(p_x is null or col = p_x)` predicates the planner
-- multiplies their selectivities, estimates ~1 row and picks nested loops over the
-- whole table. `search_scholars()` measured 13.7 s generic against 30 ms custom on
-- identical data for exactly this reason (migration 0022). plpgsql's plan cache
-- keeps using custom plans while they cost less.
--
-- Keyset pagination on `id`, not `offset` with a `count(*) over ()`. The trail is
-- the one table that only ever grows, and a total forces the whole matching set to
-- materialise for every page view — "page before you expand" (0021). `id` is a
-- bigserial, so `id < p_before_id` is both a stable cursor and an index range.
create or replace function public.read_audit_log(
  p_action       text        default null,   -- prefix: 'verification' matches 'verification.approve'
  p_actor_id     uuid        default null,
  p_subject_type text        default null,
  p_subject_id   text        default null,
  p_since        timestamptz default null,
  p_before_id    bigint      default null,   -- cursor: return rows older than this id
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
begin
  -- The gate. `authenticated` holds EXECUTE, so a seeker reaching this by hand is
  -- refused here rather than by an empty result — an empty result is
  -- indistinguishable from "nothing happened yet" and would hide a broken grant.
  if not public.is_staff() then
    raise exception 'audit log is staff only' using errcode = '42501';
  end if;

  return query
  select a.id,
         a.created_at,
         a.action,
         a.actor_id,
         -- Names, and nothing else, from `profiles` — the same shape and the same
         -- reason as `booking_counterparty_names()` (0029). Staff could read the
         -- whole row, but the result of this function cannot carry it, so no later
         -- edit to the body can widen what a caller receives. Follows erasure: a
         -- scrubbed profile reads as 'Deleted account' rather than keeping a name
         -- frozen in the trail.
         coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(p.full_name), '')) as actor_name,
         a.subject_type,
         a.subject_id,
         public.audit_payload_visible(a.before) as before,
         public.audit_payload_visible(a.after)  as after
    from public.audit_log a
    left join public.profiles p on p.id = a.actor_id
   where (p_action is null       or starts_with(a.action, lower(btrim(p_action))))
     and (p_actor_id is null     or a.actor_id = p_actor_id)
     and (p_subject_type is null or a.subject_type = p_subject_type)
     and (p_subject_id is null   or a.subject_id = p_subject_id)
     and (p_since is null        or a.created_at >= p_since)
     and (p_before_id is null    or a.id < p_before_id)
     -- The safeguarding partition, carried through to the trail. Resolved against
     -- `reports` rather than against the action name, so a new action name cannot
     -- quietly open it. Cast is uuid→text: `subject_id` is free text and holds
     -- non-uuid values ('all', for rate_limit.cleared), so casting it the other
     -- way would raise on unrelated rows.
     and (
       a.subject_type is distinct from 'report'
       or public.is_admin()
       or not exists (
         select 1 from public.reports r
          where r.id::text = a.subject_id
            and r.is_safeguarding
       )
     )
   order by a.id desc
   limit greatest(1, least(coalesce(p_limit, 50), 200));
end;
$$;

comment on function public.read_audit_log(text, uuid, text, text, timestamptz, bigint, int) is
  'The only read path to audit_log. SECURITY DEFINER because the table has no policy '
  'and no client grant, and it stays that way — immutability is worth more than a '
  'convenient SELECT. Staff only; safeguarding-report rows are admin only; the result '
  'cannot express ip or user_agent; payloads pass through audit_payload_visible(). '
  'See migration 0037 and docs/04-data-model.md §17.';

-- ─── Indexes for the filters this reader offers ──────────────────────────────
-- `audit_log_subject_ix (subject_type, subject_id, created_at desc)` already exists
-- from 0005 and serves the subject filters. These two serve the other two, and both
-- carry `id desc` so the keyset ordering comes out of the index rather than a sort.
create index if not exists audit_log_action_ix on public.audit_log (action, id desc);
create index if not exists audit_log_actor_ix  on public.audit_log (actor_id, id desc);

-- ─── Grants ──────────────────────────────────────────────────────────────────
-- Note what is NOT here: no `grant select on table public.audit_log`. The table
-- remains unreachable by every client role, which `rls_coverage.test.sql` #9
-- asserts and this migration must not change.
--
-- `anon` is revoked explicitly. The default for a new function is EXECUTE to
-- `public`, which includes `anon` — so leaving this out would publish the platform's
-- entire decision history to the internet, gated only by the `is_staff()` check
-- inside. Defence in depth: the gate and the grant, not the gate alone.
revoke execute on function
  public.read_audit_log(text, uuid, text, text, timestamptz, bigint, int)
  from public, anon;
grant execute on function
  public.read_audit_log(text, uuid, text, text, timestamptz, bigint, int)
  to authenticated;

revoke execute on function public.audit_payload_visible(jsonb) from public, anon;
revoke execute on function public.audit_redacted_keys() from public, anon;
-- `authenticated` needs neither directly — they are only ever called from inside
-- read_audit_log(), which runs as its owner. Granted to nobody on purpose.
