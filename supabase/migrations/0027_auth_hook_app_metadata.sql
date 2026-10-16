-- ─────────────────────────────────────────────────────────────────────────────
-- The role claim has to appear in two places, because two consumers read it
-- from two different ones — and until now only one of them was written.
--
-- `public.jwt_role()`, which every RLS policy depends on, reads the **top-level**
-- `user_role` claim out of `request.jwt.claims`. That has always worked.
--
-- `readRoleClaim()` in the application reads `user.app_metadata.user_role`. That
-- is not a stylistic choice: `user_metadata` is user-writable, so a role read
-- from there would be self-assignable, and top-level custom claims are not
-- surfaced on the `User` object that `supabase.auth.getUser()` returns. Only
-- `app_metadata` is both trustworthy and reachable.
--
-- The hook wrote the top-level claim only, so `app_metadata.user_role` was always
-- absent and `readRoleClaim` fell through to its safe default. Every signed-in
-- user was silently treated as a `seeker`: admins got the 403 page on /admin,
-- and scholars were shown the seeker's "My enquiries" instead of their inbox.
--
-- Nothing failed loudly, and neither test suite could see it. pgTAP asserts the
-- hook's return value, which was correct. The unit tests assert `readRoleClaim`,
-- which was also correct. The defect lived exactly in the seam between them, and
-- was caught by the first end-to-end run that signed in as an admin and asked for
-- an admin page (`tests/e2e/05-auth-and-access.spec.ts`).
--
-- Writing both keeps RLS working unchanged while making the claim visible to the
-- application. `app_metadata` is merged into, never replaced: GoTrue puts the
-- provider fields there and clobbering them would break identity linking.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  claims    jsonb;
  app_meta  jsonb;
  top_role  public.app_role;
begin
  select ur.role
    into top_role
    from public.user_roles ur
   where ur.user_id = (event ->> 'user_id')::uuid
   order by case ur.role
              when 'admin'     then 4
              when 'moderator' then 3
              when 'scholar'   then 2
              else 1
            end desc
   limit 1;

  claims := coalesce(event -> 'claims', '{}'::jsonb);

  -- Read by public.jwt_role(), and therefore by every RLS policy.
  claims := jsonb_set(claims, '{user_role}', to_jsonb(coalesce(top_role::text, 'seeker')));

  -- Read by readRoleClaim() in the app. Merge, do not replace.
  app_meta := coalesce(claims -> 'app_metadata', '{}'::jsonb);
  app_meta := jsonb_set(app_meta, '{user_role}', to_jsonb(coalesce(top_role::text, 'seeker')));
  claims := jsonb_set(claims, '{app_metadata}', app_meta);

  return jsonb_set(event, '{claims}', claims);
end;
$$;

grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from authenticated, anon, public;
