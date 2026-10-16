-- ─────────────────────────────────────────────────────────────────────────────
-- Persist the role into auth.users.raw_app_meta_data, so the application can see
-- it at all.
--
-- Migration 0027 put the role into the JWT in two places: the top-level
-- `user_role` claim that `public.jwt_role()` and therefore every RLS policy
-- reads, and a copy under `app_metadata`. That fixed the token and changed
-- nothing the user could observe, because the application never reads the token.
--
-- `supabase.auth.getUser()` — which this project mandates over `getSession()` —
-- asks the auth server to validate the JWT and returns the **stored user
-- record**. Its `app_metadata` is `auth.users.raw_app_meta_data` straight from
-- the table, not the claims that were minted into the token. A custom access
-- token hook shapes the token only, so `readRoleClaim()` kept reading an
-- `app_metadata` that had never had a role written to it:
--
--     {"provider": "email", "providers": ["email"]}
--
-- The consequence was not a visible error, because `getSessionContext()`
-- resolves `lowerRole(claimed, actual)` — a deliberate belt-and-braces rule where
-- a disagreement between the claim and the `user_roles` table resolves to the
-- *lesser* privilege. With the claim always absent it always read `seeker`, so
-- the safety net silently became the answer: admins were shown the 403 page on
-- /admin, and scholars were shown the seeker's "My enquiries" rather than their
-- own inbox. Roles were seeded correctly and the hook was returning the right
-- value the whole time.
--
-- So the row has to carry the role too. This trigger keeps
-- `raw_app_meta_data.user_role` equal to the user's highest role, and backfills
-- everyone who already exists.
--
-- Note the two writes are not redundant. The token claim is what RLS trusts
-- inside the database; this column is what the application reads. They are
-- derived from the same query, and `getSessionContext()` still cross-checks both
-- against `user_roles` and takes the lower — which is why this migration makes
-- the product work without making it more permissive than before.
-- ─────────────────────────────────────────────────────────────────────────────

-- ─── The highest role a user holds, or 'seeker' ──────────────────────────────
-- Shared by the stamp below and mirrors the ordering the access-token hook uses.
-- Kept as its own function so the two can never drift into disagreeing about
-- which role wins.
create or replace function public.highest_user_role(p_user_id uuid)
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select ur.role
        from public.user_roles ur
       where ur.user_id = p_user_id
       order by case ur.role
                  when 'admin'     then 4
                  when 'moderator' then 3
                  when 'scholar'   then 2
                  else 1
                end desc
       limit 1
    ),
    'seeker'::public.app_role
  );
$$;

revoke execute on function public.highest_user_role(uuid) from public, anon, authenticated;

-- ─── Write it onto the user record ───────────────────────────────────────────
create or replace function public.sync_role_to_app_metadata(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Merge, never replace. GoTrue owns `provider` and `providers` in this column
  -- and uses them for identity linking; overwriting the object would break
  -- signing in with a linked provider.
  update auth.users u
     set raw_app_meta_data =
           coalesce(u.raw_app_meta_data, '{}'::jsonb)
           || jsonb_build_object('user_role', public.highest_user_role(p_user_id)::text)
   where u.id = p_user_id
     -- Skip the write when nothing changes. Without this the backfill and every
     -- no-op role write would churn auth.users for no reason.
     and coalesce(u.raw_app_meta_data ->> 'user_role', '')
         is distinct from public.highest_user_role(p_user_id)::text;
end;
$$;

revoke execute on function public.sync_role_to_app_metadata(uuid) from public, anon, authenticated;

-- ─── Keep it in step with user_roles ─────────────────────────────────────────
create or replace function public.user_roles_sync_app_metadata()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A delete can lower the highest role, and an update can move the row to a
  -- different user, so both sides need recomputing rather than just the new one.
  if tg_op in ('DELETE', 'UPDATE') then
    perform public.sync_role_to_app_metadata(old.user_id);
  end if;

  if tg_op in ('INSERT', 'UPDATE') then
    perform public.sync_role_to_app_metadata(new.user_id);
  end if;

  return null;
end;
$$;

drop trigger if exists user_roles_sync_app_metadata on public.user_roles;

create trigger user_roles_sync_app_metadata
  after insert or update or delete on public.user_roles
  for each row execute function public.user_roles_sync_app_metadata();

comment on trigger user_roles_sync_app_metadata on public.user_roles is
  'Keeps auth.users.raw_app_meta_data.user_role equal to the highest role held. '
  'readRoleClaim() reads that column via getUser(); without this every signed-in '
  'user resolves to seeker. See migration 0028.';

-- ─── Backfill ────────────────────────────────────────────────────────────────
-- Everyone who signed up before this migration, including the seeded accounts.
do $$
declare
  u record;
begin
  for u in select id from auth.users loop
    perform public.sync_role_to_app_metadata(u.id);
  end loop;
end;
$$;
