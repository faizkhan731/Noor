-- ─────────────────────────────────────────────────────────────────────────────
-- Make account creation survive a signup that has no email address.
--
-- `handle_new_user` derived the display name as:
--
--     coalesce(metadata full_name, metadata name, split_part(new.email, '@', 1))
--
-- Every branch of that is NULL for a phone signup — `auth.users.email` is
-- nullable and GoTrue leaves it empty when the identity is a phone number — and
-- `profiles.full_name` is NOT NULL. So the trigger would raise a not-null
-- violation, the insert into `auth.users` would roll back with it, and signing in
-- by phone would fail at the very first attempt with a 500 and no useful message.
-- Nothing in the existing suite covered it, because until now there was no way to
-- create a user without an email.
--
-- The fix adds two more fallbacks and makes the last one unconditional, so the
-- expression cannot evaluate to NULL no matter what GoTrue supplies.
--
-- It also copies the phone onto the profile. Those two columns have existed since
-- 0002 and nothing has ever written to them; leaving them empty while the user
-- signed in *with* that number would be a lie by omission.
--
-- `phone_verified` cannot be settled by the INSERT trigger alone. GoTrue inserts
-- the row and only *then* stamps `phone_confirmed_at` — measured at 40ms later —
-- so an AFTER INSERT trigger always reads NULL and would record every verified
-- phone as unverified. The second trigger below closes that gap.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  display_name text;
begin
  display_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    -- A phone signup has no email. The number is a poor display name but it is
    -- honest, recognisable to its owner, and replaced the moment they complete
    -- onboarding. Better than inventing one.
    nullif(btrim(coalesce(new.phone, '')), ''),
    -- Unconditional floor. `full_name` is NOT NULL and a failure here rolls back
    -- the whole signup, so this branch exists to guarantee the expression can
    -- never be NULL — not because it is a good name.
    'New member'
  );

  insert into public.profiles (id, full_name, avatar_url, phone, phone_verified)
  values (
    new.id,
    display_name,
    new.raw_user_meta_data ->> 'avatar_url',
    nullif(btrim(coalesce(new.phone, '')), ''),
    -- Confirmed by GoTrue before this trigger runs: the OTP *was* the proof of
    -- possession. Anything arriving without a confirmation timestamp is not
    -- treated as verified.
    new.phone_confirmed_at is not null
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'seeker')
  on conflict do nothing;

  return new;
end;
$$;

comment on function public.handle_new_user() is
  'Creates the profile and default role for a new auth user. Must tolerate a NULL '
  'email: a phone signup has none, and profiles.full_name is NOT NULL, so a NULL '
  'here rolls back the entire signup. See migration 0031.';

-- ─── Keep phone_verified honest ──────────────────────────────────────────────
-- GoTrue confirms the number in a separate UPDATE after the insert, so this is
-- where verification actually becomes true. Without it `phone_verified` is false
-- for everyone forever — the sort of column that looks implemented and silently
-- answers the wrong question the first time something gates on it.
-- Documented on the function rather than the trigger, since COMMENT ON TRIGGER
-- on auth.users needs ownership we do not have.
create or replace function public.sync_phone_verified()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles p
     set phone = nullif(btrim(coalesce(new.phone, '')), ''),
         phone_verified = new.phone_confirmed_at is not null
   where p.id = new.id
     -- Skip no-op writes. This trigger fires on every session refresh that
     -- touches auth.users, and churning profiles on each one would invalidate
     -- caches keyed on it for no reason.
     and (p.phone is distinct from nullif(btrim(coalesce(new.phone, '')), '')
       or p.phone_verified is distinct from (new.phone_confirmed_at is not null));

  return null;
end;
$$;

-- No `drop trigger if exists` guard, and no `comment on trigger`, deliberately.
-- `auth.users` is owned by `supabase_auth_admin`: CREATE TRIGGER needs only the
-- TRIGGER privilege, which the migration role has, but DROP TRIGGER and COMMENT
-- both require *ownership* and fail with "must be owner of relation users". That
-- is why 0002 creates `on_auth_user_created` bare, and this follows suit.
-- Migrations run once against a fresh database, so the guard bought nothing.
create trigger on_auth_user_phone_confirmed
  after update of phone, phone_confirmed_at on auth.users
  for each row execute function public.sync_phone_verified();
