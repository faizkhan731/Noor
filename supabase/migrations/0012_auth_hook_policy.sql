-- ═════════════════════════════════════════════════════════════════════════════
-- 0012 · Let the auth server read roles
--
-- THE BUG THIS FIXES
--
-- `custom_access_token_hook` is invoked by GoTrue as `supabase_auth_admin`, and
-- it is *not* SECURITY DEFINER — so it runs with that role's privileges and is
-- subject to RLS on `user_roles`. None of the policies in 0006 match
-- supabase_auth_admin, so the lookup returned zero rows, the hook fell back to
-- its default, and **every user was stamped `user_role: seeker` regardless of
-- their actual role.**
--
-- The failure mode is the dangerous kind: nothing errors. Sign-in succeeds, the
-- claim is present and well-formed, and it is simply wrong. A scholar sees a
-- seeker's dashboard; an admin is locked out of their own console. It surfaced
-- only because the JWT was decoded and inspected.
--
-- WHY A POLICY RATHER THAN SECURITY DEFINER
--
-- Making the hook SECURITY DEFINER would also work, but it would run the whole
-- function as `postgres` — full superuser rights for what is a single SELECT.
-- An explicit, narrowly-scoped read policy is least privilege, and it makes the
-- auth server's access visible in `pg_policies` instead of hidden inside a
-- function body.
-- ═════════════════════════════════════════════════════════════════════════════

create policy user_roles_auth_admin_read on public.user_roles
  as permissive
  for select
  to supabase_auth_admin
  using (true);

comment on policy user_roles_auth_admin_read on public.user_roles is
  'Lets GoTrue resolve a user''s role when minting a JWT (custom_access_token_hook). Read-only, and scoped to supabase_auth_admin alone.';

-- The hook also reads nothing else, so no further grants are required. Kept
-- explicit rather than relying on ownership defaults.
grant usage on schema public to supabase_auth_admin;
