-- ─────────────────────────────────────────────────────────────────────────────
-- read_audit_log() — migration 0037
--
-- `docs/02-feature-list.md` F4 promises an immutable decision audit trail. The
-- write half was right from 0005 and the read half did not exist, so the promise
-- was unobservable: nobody could read the trail at all.
--
-- Making it readable is the easy part. These tests are about the three things that
-- could have been traded away to get there:
--
--   1. **Immutability.** The reader must not have cost `audit_log` its
--      deny-everything posture. No policy, no grant, no client write path — after
--      this migration exactly as before it.
--   2. **The safeguarding partition.** `resolve_report()` writes an audit row for
--      every report including the child-safety ones, so an unfiltered reader hands
--      a moderator the id, handler and resolution of every safeguarding report
--      through a back door while the front door stays locked (docs/03 UF-7).
--   3. **Payload redaction, in the database.** `before`/`after` are unconstrained
--      jsonb, and `audit_log` is the one table `erase_account()` deliberately does
--      not touch (0024). A `phone` in a payload would be a permanent copy of the
--      data a user asked us to destroy, which is a DPDP problem and not a display
--      one — so it has to be stripped by the function, not by a template.
-- ─────────────────────────────────────────────────────────────────────────────
begin;
select plan(30);

-- ═══ 1. The table is exactly as shut as it was ═══════════════════════════════

select is(
  (select count(*)::int
     from pg_policy pol
     join pg_class c on c.oid = pol.polrelid
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'audit_log'),
  0,
  'audit_log still has zero policies — the reader is a function, not a policy'
);

select ok(
  not has_table_privilege('anon', 'public.audit_log', 'SELECT'),
  'anon cannot select from audit_log'
);

select ok(
  not has_table_privilege('authenticated', 'public.audit_log', 'SELECT'),
  'authenticated cannot select from audit_log — 0037 added no table grant'
);

select ok(
  not has_table_privilege('authenticated', 'public.audit_log', 'INSERT')
  and not has_table_privilege('authenticated', 'public.audit_log', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.audit_log', 'DELETE'),
  'authenticated has no write path to audit_log — append-only stays append-only'
);

select ok(
  not has_table_privilege('anon', 'public.audit_log', 'INSERT')
  and not has_table_privilege('anon', 'public.audit_log', 'UPDATE')
  and not has_table_privilege('anon', 'public.audit_log', 'DELETE'),
  'anon has no write path to audit_log either'
);

-- The reader itself must be read-only. A `security definer` function is the one
-- place a write could hide, since it runs as the owner and bypasses both the
-- missing grant and the missing policy.
select ok(
  (select p.prosrc from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'read_audit_log')
  !~* '(insert|update|delete|truncate)\s',
  'read_audit_log() contains no write statement — it cannot alter the trail it reads'
);

-- ═══ 2. Shape and reachability of the function ═══════════════════════════════

select is(
  (select p.prosecdef from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'read_audit_log'),
  true,
  'security definer — it has to be, because no client role may touch the table'
);

select is(
  (select p.provolatile::text from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'read_audit_log'),
  's',
  'stable, not volatile: a reader that claimed to write would be planned as one'
);

-- Structural, not behavioural. No data shape and no later edit to the body can
-- make this function emit a raw IP address, because there is nowhere to put one.
select ok(
  (select pg_get_function_result(p.oid) from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'read_audit_log')
  !~* '(\bip\b|user_agent)',
  'the result type cannot express ip or user_agent — the two columns staff do not get'
);

select ok(
  not has_function_privilege(
    'anon',
    'public.read_audit_log(text, uuid, text, text, timestamptz, bigint, int)',
    'execute'),
  'anon may not execute it — the default EXECUTE-to-public was revoked'
);

select ok(
  has_function_privilege(
    'authenticated',
    'public.read_audit_log(text, uuid, text, text, timestamptz, bigint, int)',
    'execute'),
  'authenticated may execute it; the is_staff() gate inside decides the rest'
);

select ok(
  not has_function_privilege('authenticated', 'public.audit_payload_visible(jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.audit_payload_visible(jsonb)', 'execute'),
  'the redaction helper is granted to no client role — it is only ever called from '
  'inside the definer function, and a caller who could invoke it directly could '
  'diff it against a payload they were not given'
);

-- ═══ 3. Redaction, at every nesting depth ════════════════════════════════════

select is(
  public.audit_payload_visible('{"phone":"+91 90000 00000"}'::jsonb) -> 'phone',
  '"[redacted]"'::jsonb,
  'a phone number at the top level is redacted'
);

select is(
  public.audit_payload_visible('{"a":{"b":{"email":"x@y.z"}}}'::jsonb) #> '{a,b,email}',
  '"[redacted]"'::jsonb,
  'and three levels down — the redaction is recursive, not a top-level key sweep'
);

select is(
  public.audit_payload_visible('{"l":[{"date_of_birth":"1990-01-01"}]}'::jsonb) #> '{l,0,date_of_birth}',
  '"[redacted]"'::jsonb,
  'and inside an array element, which a jsonb - text[] delete would have missed'
);

select is(
  public.audit_payload_visible(
    '{"ADDRESS_LINE":"12 Somewhere St"}'::jsonb) -> 'ADDRESS_LINE',
  '"[redacted]"'::jsonb,
  'key matching is case-insensitive — to_jsonb(row) casing must not be a bypass'
);

select is(
  public.audit_payload_visible('{"reason_code":"illegible","rows_removed":3}'::jsonb),
  '{"reason_code":"illegible","rows_removed":3}'::jsonb,
  'everything the current writers actually record survives untouched'
);

select is(
  public.audit_payload_visible('{"l":[]}'::jsonb) -> 'l',
  '[]'::jsonb,
  'an empty array stays an empty array — jsonb_agg over no rows returns NULL, and '
  'a list turning into a missing value would read as a lost field'
);

select is(
  public.audit_payload_visible(null::jsonb),
  null,
  'NULL in, NULL out: most audit rows have no `before` at all'
);

select ok(
  public.audit_redacted_keys() @> array['phone', 'email', 'date_of_birth', 'address_line']::text[],
  'the key list covers the four columns AGENTS.md names under the "cannot express" rule'
);

select ok(
  not (public.audit_redacted_keys() && array['gender', 'marital_status']::text[]),
  'and does not cover gender or marital_status, which scholar_public_profile() '
  'publishes to anon on purpose (0030)'
);

-- ═══ 4. Behaviour: the gate, the partition, the cursor ═══════════════════════

-- Two reports, one of them safeguarding, each with the audit row `resolve_report()`
-- would have written for it.
insert into public.reports (id, reporter_id, subject_type, subject_id, reason, is_safeguarding)
values ('a5d17000-0000-4000-8000-00000000000a', null, 'review', 'probe-a', 'safeguarding', true),
       ('a5d17000-0000-4000-8000-00000000000b', null, 'review', 'probe-b', 'spam', false);

insert into public.audit_log (actor_id, action, subject_type, subject_id, after, ip, user_agent)
values ('22222222-2222-4222-8222-222222222201', 'report.actioned', 'report',
        'a5d17000-0000-4000-8000-00000000000a',
        '{"resolution":"escalated to the safeguarding lead"}', '203.0.113.9', 'pgtap'),
       ('22222222-2222-4222-8222-222222222201', 'report.actioned', 'report',
        'a5d17000-0000-4000-8000-00000000000b',
        '{"resolution":"review hidden"}', '203.0.113.9', 'pgtap');

-- A payload of the shape a future audit writer would produce. The assertions in
-- section 3 exercise `audit_payload_visible()` directly, which would all stay green
-- if somebody deleted the call to it from the reader — so this row exists to prove
-- the reader actually applies it.
insert into public.audit_log (actor_id, action, subject_type, subject_id, before, after)
values ('22222222-2222-4222-8222-222222222201', 'pgtap.probe', 'profile', 'probe-subject',
        '{"phone":"+91 90000 00000","full_name":"Somebody"}',
        '{"nested":{"date_of_birth":"1990-01-01"},"reason_code":"illegible"}');

set local role authenticated;

-- A seeker holds EXECUTE, so the refusal has to come from the function. An empty
-- result would be indistinguishable from "nothing has happened yet", which is how
-- a broken grant hides for a milestone.
set local request.jwt.claims =
  '{"sub":"33333333-3333-4333-8333-333333333301","user_role":"seeker"}';

select throws_ok(
  'select * from public.read_audit_log()',
  '42501',
  'audit log is staff only',
  'a seeker is refused outright rather than handed an empty trail'
);

set local request.jwt.claims =
  '{"sub":"22222222-2222-4222-8222-222222222203","user_role":"moderator"}';

select isnt_empty(
  $$ select id from public.read_audit_log() $$,
  'a moderator can read the trail — which is the whole point of the migration'
);

-- End to end, through the function a page actually calls. This is the assertion
-- that fails if the `audit_payload_visible()` call is ever dropped from the reader.
select is(
  (select before -> 'phone' from public.read_audit_log(p_action => 'pgtap.probe')
    where action = 'pgtap.probe'),
  '"[redacted]"'::jsonb,
  'the reader redacts, not merely the helper: a phone in `before` comes back masked'
);

select is(
  (select after #> '{nested,date_of_birth}' from public.read_audit_log(p_action => 'pgtap.probe')
    where action = 'pgtap.probe'),
  '"[redacted]"'::jsonb,
  'and it redacts inside `after` too, recursively'
);

select is(
  (select count(*)::int from public.read_audit_log(p_subject_type => 'report')
    where subject_id = 'a5d17000-0000-4000-8000-00000000000a'),
  0,
  'a moderator does NOT see the audit row for a safeguarding report — the '
  'partition is carried through the trail, not just through reports'
);

select is(
  (select count(*)::int from public.read_audit_log(p_subject_type => 'report')
    where subject_id = 'a5d17000-0000-4000-8000-00000000000b'),
  1,
  'and does see the ordinary one, so the filter is the partition and not a blanket'
);

set local request.jwt.claims =
  '{"sub":"22222222-2222-4222-8222-222222222201","user_role":"admin"}';

select is(
  (select count(*)::int from public.read_audit_log(p_subject_type => 'report')
    where subject_id = 'a5d17000-0000-4000-8000-00000000000a'),
  1,
  'an admin does see it — somebody has to be able to audit a safeguarding decision'
);

select ok(
  (select actor_name from public.read_audit_log(p_subject_type => 'report')
    where subject_id = 'a5d17000-0000-4000-8000-00000000000b') is not null,
  'the actor resolves to a display name — a trail of bare uuids is not "who"'
);

-- The cursor. `id` is a bigserial so it is monotonic; the reader pages on
-- `id < p_before_id` rather than on OFFSET plus a count, because a total forces the
-- whole matching set to materialise on a table that only grows (0021).
select is(
  (select count(*)::int from public.read_audit_log(
      p_before_id => (select min(id) from public.read_audit_log(p_subject_type => 'report'))
    ) where subject_type = 'report'),
  0,
  'p_before_id is strict: paging past the oldest visible row yields none of it back'
);

reset role;
select * from finish();
rollback;
