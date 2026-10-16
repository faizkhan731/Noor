-- ═════════════════════════════════════════════════════════════════════════════
-- Onboarding guarantees
--
-- The three rules M4 introduces are enforced in the database, so they are
-- tested there rather than through the wizard UI that happens to call them:
--
--   1. completion_score is derived, never asserted by a client
--   2. a profile cannot go live below the publish threshold
--   3. TS-2 — services involving children do not surface for unverified scholars
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

create temporary table t on commit drop as
select
  (select id from public.scholars order by slug limit 1) as complete_id,
  (select id from public.services where slug = 'quran-teaching') as minors_service,
  (select id from public.services where slug = 'nikah') as adult_service;

-- ─── Slug generation ─────────────────────────────────────────────────────────
select is(
  public.generate_scholar_slug('Hafiz Bilal Ahmed'),
  'hafiz-bilal-ahmed-2',
  'a colliding name gets a numeric suffix rather than failing the insert'
);

select is(
  public.generate_scholar_slug('  Mufti   Zayd  Al-Rahmani!! '),
  'mufti-zayd-al-rahmani',
  'punctuation and runs of whitespace collapse to a clean slug'
);

select matches(
  public.generate_scholar_slug('محمد'),
  '^scholar-[a-z0-9]{8}$',
  'a name in a non-Latin script still yields a usable slug rather than an empty one'
);

-- ─── Completion score is derived ─────────────────────────────────────────────
select cmp_ok(
  (select public.compute_completion_score(complete_id)::int from t),
  '>=', 60::int,
  'a fully seeded scholar scores at or above the publish threshold'
);

select is(
  public.compute_completion_score('00000000-0000-0000-0000-0000000000ff'),
  null,
  'an unknown scholar scores null rather than raising'
);

-- A client-asserted score must not survive: the publish trigger recomputes.
update public.scholars set completion_score = 100, status = 'unlisted'
 where id = (select complete_id from t);

-- ─── Publish threshold ───────────────────────────────────────────────────────
-- Build a deliberately empty draft and try to publish it.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
) values (
  '00000000-0000-0000-0000-000000000000',
  '22222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated',
  'empty@example.test', 'x', now(), '{}'::jsonb, '{}'::jsonb, now(), now(),
  '', '', '', '', '', '', '', ''
);

insert into public.scholars (id, slug, status)
values ('22222222-2222-4222-8222-222222222222', 'draft-under-test', 'draft');

select is(
  public.compute_completion_score('22222222-2222-4222-8222-222222222222'),
  0::smallint,
  'an empty draft scores zero'
);

select throws_ok(
  $$ update public.scholars set status = 'listed'
      where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null,
  'an incomplete profile cannot be published, whatever the action layer does'
);

select is(
  (select status::text from public.scholars where id = '22222222-2222-4222-8222-222222222222'),
  'draft',
  'the rejected publish left the profile as a draft'
);

select lives_ok(
  $$ update public.scholars set status = 'listed'
      where id = (select complete_id from t) $$,
  'a complete profile publishes'
);

select isnt(
  (select published_at from public.scholars s join t on t.complete_id = s.id),
  null,
  'publishing stamps published_at'
);

-- ─── TS-2 · services involving children ──────────────────────────────────────
-- Uses a scholar who is already listed but NOT document_verified, rather than
-- publishing the empty draft — that would hit the publish guard above, which is
-- correct behaviour and would abort the script.
create temporary table t2 on commit drop as
select id from public.scholars
 where status = 'listed' and verification_level < 'document_verified'
 limit 1;

insert into public.scholar_services (scholar_id, service_id, mode, is_active)
select (select id from t2), (select minors_service from t), 'both', true
on conflict (scholar_id, service_id) do update set is_active = true;

select is_empty(
  format(
    $$ select id from public.search_scholars(p_service_ids := array[%s]::int[])
        where id = '%s' $$,
    (select minors_service from t), (select id from t2)
  ),
  'an unverified scholar does not surface for a service involving children (TS-2)'
);

-- The same scholar, once verified, does surface — proving the gate is on
-- verification and not simply a broken filter.
update public.scholars set verification_level = 'document_verified'
 where id = (select id from t2);

select isnt_empty(
  format(
    $$ select id from public.search_scholars(p_service_ids := array[%s]::int[])
        where id = '%s' $$,
    (select minors_service from t), (select id from t2)
  ),
  'once document_verified, the same scholar does surface for that service'
);

select * from finish();
rollback;
