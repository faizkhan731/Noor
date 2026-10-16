-- ═════════════════════════════════════════════════════════════════════════════
-- Access-token hook
--
-- Regression cover for a bug that shipped and was invisible: the hook is called
-- as `supabase_auth_admin` and is not SECURITY DEFINER, so RLS on `user_roles`
-- silently returned zero rows and EVERY user was stamped `user_role: seeker`.
--
-- Nothing errored. Sign-in worked, the claim was present and well-formed, and it
-- was simply wrong — scholars would have seen a seeker's dashboard and admins
-- would have been locked out of their own console. Fixed in 0012.
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

-- ─── The hook can actually see the data it depends on ────────────────────────
select ok(
  has_table_privilege('supabase_auth_admin', 'public.user_roles', 'SELECT'),
  'supabase_auth_admin holds the table grant on user_roles'
);

select isnt_empty(
  $$ select policyname from pg_policies
      where schemaname = 'public' and tablename = 'user_roles'
        and 'supabase_auth_admin' = any (roles) and cmd = 'SELECT' $$,
  'an RLS policy lets supabase_auth_admin read user_roles — the grant alone is not enough'
);

-- ─── The hook returns the highest role held ──────────────────────────────────
create temporary table t_user on commit drop as
select id from public.profiles order by id limit 1;

select is(
  public.custom_access_token_hook(
    jsonb_build_object('user_id', (select id from t_user)::text, 'claims', '{}'::jsonb)
  ) -> 'claims' ->> 'user_role',
  'scholar',
  'a seeded scholar resolves to scholar, not the seeker default'
);

insert into public.user_roles (user_id, role) select id, 'admin' from t_user;

select is(
  public.custom_access_token_hook(
    jsonb_build_object('user_id', (select id from t_user)::text, 'claims', '{}'::jsonb)
  ) -> 'claims' ->> 'user_role',
  'admin',
  'holding several roles resolves to the highest'
);

-- ─── Unknown users get the least privilege, not an error ─────────────────────
select is(
  public.custom_access_token_hook(
    jsonb_build_object('user_id', '00000000-0000-0000-0000-0000000000ff', 'claims', '{}'::jsonb)
  ) -> 'claims' ->> 'user_role',
  'seeker',
  'an unknown user id degrades to seeker rather than throwing'
);

-- ─── Existing claims survive ─────────────────────────────────────────────────
select is(
  public.custom_access_token_hook(
    jsonb_build_object(
      'user_id', (select id from t_user)::text,
      'claims', '{"sub":"abc","email":"a@b.com"}'::jsonb
    )
  ) -> 'claims' ->> 'email',
  'a@b.com',
  'the hook adds a claim without discarding the ones GoTrue set'
);

-- ─── The hook is not callable by clients ─────────────────────────────────────
select is_empty(
  $$ select 1 where has_function_privilege('anon', 'public.custom_access_token_hook(jsonb)', 'EXECUTE')
                 or has_function_privilege('authenticated', 'public.custom_access_token_hook(jsonb)', 'EXECUTE') $$,
  'no client role can execute the token hook'
);

-- ── The claim must reach the application, not only the RLS policies ──────────
-- Regression guard for migration 0027. `jwt_role()` reads the top-level claim;
-- `readRoleClaim()` reads app_metadata. Writing only the first made every
-- signed-in user a seeker in the UI while RLS behaved correctly.
select is(
  public.custom_access_token_hook(
    jsonb_build_object('user_id', '22222222-2222-4222-8222-222222222201'::uuid,
                       'claims', '{}'::jsonb)
  ) #>> '{claims,app_metadata,user_role}',
  'admin',
  'hook writes the role into app_metadata, where readRoleClaim looks'
);

select is(
  public.custom_access_token_hook(
    jsonb_build_object('user_id', '22222222-2222-4222-8222-222222222201'::uuid,
                       'claims', '{}'::jsonb)
  ) #>> '{claims,user_role}',
  'admin',
  'hook still writes the top-level claim that jwt_role() and RLS depend on'
);

select is(
  public.custom_access_token_hook(
    jsonb_build_object('user_id', '22222222-2222-4222-8222-222222222201'::uuid,
                       'claims', jsonb_build_object('app_metadata',
                                   jsonb_build_object('provider', 'email')))
  ) #>> '{claims,app_metadata,provider}',
  'email',
  'app_metadata is merged, not replaced — GoTrue provider fields survive'
);


-- ── The role must also reach auth.users.raw_app_meta_data ───────────────────
-- Regression guard for migration 0028. The access-token hook shapes the JWT;
-- `supabase.auth.getUser()` returns the stored user record instead, so without
-- this column the application read no role at all and `lowerRole(claimed,
-- actual)` resolved every signed-in user to `seeker`.
select is(
  (select raw_app_meta_data ->> 'user_role' from auth.users where email = 'admin@example.test'),
  'admin',
  'existing users are backfilled with their highest role'
);

select is(
  (select raw_app_meta_data ->> 'provider' from auth.users where email = 'admin@example.test'),
  'email',
  'the stamp merges into app_metadata rather than replacing GoTrue''s fields'
);

-- Granting a role must be visible to the app immediately, not at next sign-in.
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'seeker@example.test';

select is(
  (select raw_app_meta_data ->> 'user_role' from auth.users where email = 'seeker@example.test'),
  'admin',
  'granting a higher role restamps the user record'
);

delete from public.user_roles
 where role = 'admin'
   and user_id = (select id from auth.users where email = 'seeker@example.test');

select is(
  (select raw_app_meta_data ->> 'user_role' from auth.users where email = 'seeker@example.test'),
  'seeker',
  'revoking a role lowers the stamp — privilege does not linger'
);

select * from finish();
rollback;

