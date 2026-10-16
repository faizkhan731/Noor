-- ═════════════════════════════════════════════════════════════════════════════
-- 0041 · No contact detail ever becomes a display name or a public slug
--
-- Two defects with one root: the signup trigger filled `profiles.full_name`
-- with a *contact detail* when it had no real name, and everything downstream
-- treated that column as a name.
--
--   1. `handle_new_user` (0002, 0031) defaulted `full_name` to
--      `split_part(email, '@', 1)`, or — for a phone signup — to the phone number
--      itself. `full_name` is what `booking_counterparty_names()` (0029), the
--      requests board (0032) and `conversation_counterparties()` (0040) return to
--      the *other* party. So a phone-signup seeker who sent an enquiry before
--      finishing onboarding showed the scholar their phone number, pre-acceptance:
--      exactly the leak PRD TS-1 forbids and those functions were written to make
--      unrepresentable. The return types could not express `phone`; the value
--      arrived anyway, laundered through `full_name`.
--
--   2. The scholar wizard minted the public slug from `full_name` *before* the
--      typed name was saved, so a new scholar's permanent URL was
--      `/scholars/<email-local-part>` or `/scholars/<phone digits>`. Measured
--      locally: `verify-auth-scholar-1792155500145` — an email local part — as a
--      published slug.
--
-- The fix, in layers, so no single forgotten call site reopens it:
--
--   a. The default name is a neutral placeholder, never a contact detail.
--   b. A guard trigger on `scholars` refuses any slug that contains the owner's
--      phone digits, their email local part, or a phone-shaped run of digits —
--      whatever path wrote it (the wizard, a raw PostgREST PATCH, a script).
--   c. `refresh_draft_slug()` re-derives a draft's slug from the name the
--      scholar actually typed, and only while the profile has never been
--      published (a published URL is somebody's bookmark).
--   d. Existing rows that carry the old defaults are repaired.
--
-- Source of truth: docs/04-data-model.md §1 (signup trigger) and §4 (slug).
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── Helpers ─────────────────────────────────────────────────────────────────

-- The one slugifier. `generate_scholar_slug` had it inline; the guard needs the
-- identical transformation to compare like with like, and two copies drift.
create or replace function public.slugify_name(p_text text)
returns text
language sql
stable
set search_path = ''
as $$
  select left(
           btrim(
             regexp_replace(lower(extensions.unaccent(coalesce(p_text, ''))), '[^a-z0-9]+', '-', 'g'),
             '-'),
           60);
$$;

comment on function public.slugify_name(text) is
  'Lower-case, unaccented, [a-z0-9-] only, trimmed, at most 60 chars. Shared by '
  'generate_scholar_slug and the slug privacy guard so both see the same string. '
  'See migration 0041.';

-- An opaque slug. Letters only, deliberately: the old fallback took eight hex
-- characters of an md5, and eight hex characters are all digits often enough
-- (~4%) to look like — and trip the guard for — a phone number.
create or replace function public.opaque_scholar_slug()
returns text
language sql
volatile
set search_path = ''
as $$
  select 'scholar-' || translate(substr(md5(gen_random_uuid()::text), 1, 8),
                                 '0123456789', 'ghijkmnpqr');
$$;

/**
 * Would this slug publish a contact detail of this user?
 *
 * SECURITY DEFINER because it reads `auth.users` (email, phone). It returns a
 * boolean, but a boolean about someone else's email is still an oracle, so
 * EXECUTE is revoked from every client role below; only the trigger and the
 * definer functions in this migration call it.
 */
create or replace function public.slug_exposes_contact(p_slug text, p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_digits    text := regexp_replace(coalesce(p_slug, ''), '[^0-9]', '', 'g');
  v_email     text;
  v_phones    text[];
  v_phone     text;
  v_name_slug text;
  v_local     text;
  v_candidate text;
begin
  -- A phone-shaped run, whoever it belongs to. Names do not contain seven
  -- consecutive digits; numbers people type into the name field do.
  if p_slug ~ '[0-9]{7,}' then
    return true;
  end if;

  select u.email, array[u.phone, p.phone], public.slugify_name(p.full_name)
    into v_email, v_phones, v_name_slug
    from auth.users u
    left join public.profiles p on p.id = u.id
   where u.id = p_user_id;

  -- The owner's own number, even split across segments ("98200-11223"). The
  -- last seven digits: the subscriber number survives with or without a
  -- country code, a trunk zero or the formatting someone typed.
  foreach v_phone in array coalesce(v_phones, '{}'::text[]) loop
    v_phone := regexp_replace(coalesce(v_phone, ''), '[^0-9]', '', 'g');
    if length(v_phone) >= 7 and position(right(v_phone, 7) in v_digits) > 0 then
      return true;
    end if;
  end loop;

  -- The email local part, and its pre-`+` form ("name+tag@…").
  v_local := split_part(coalesce(v_email, ''), '@', 1);
  foreach v_candidate in array array[
    public.slugify_name(v_local),
    public.slugify_name(split_part(v_local, '+', 1))
  ] loop
    continue when length(replace(v_candidate, '-', '')) < 3;
    continue when position(v_candidate in p_slug) = 0;
    -- Allowed only when the scholar's typed name contains it *and is more than
    -- it*: "Bilal Ahmed" with bilal@… is a name; a name that is exactly the
    -- local part is indistinguishable from the old default, so it is refused
    -- and the caller falls back to an opaque slug. A rare false positive costs a
    -- less pretty URL; a false negative publishes an email address.
    if v_name_slug is null
       or v_name_slug = v_candidate
       or position(v_candidate in v_name_slug) = 0 then
      return true;
    end if;
  end loop;

  return false;
end;
$$;

revoke execute on function public.slug_exposes_contact(text, uuid) from public, anon, authenticated;
grant execute on function public.slug_exposes_contact(text, uuid) to service_role;

comment on function public.slug_exposes_contact(text, uuid) is
  'True if the slug contains a 7+ digit run, the owner''s phone digits, or their '
  'email local part (unless their typed name contains and extends it). Client '
  'roles cannot call it: it would be an oracle over auth.users. Migration 0041.';

-- ─── a. The default name ─────────────────────────────────────────────────────
-- Placeholder text, not a contact detail. Shown to the user themselves until
-- they type a name, and to a counterparty if they never do — which is honest
-- ("New member") where the old value was their phone number.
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
    -- Never the email local part and never the phone number: `full_name` is
    -- returned to other users by the counterparty functions, so a contact
    -- detail stored here is a contact detail published. See migration 0041.
    'New member'
  );

  insert into public.profiles (id, full_name, avatar_url, phone, phone_verified)
  values (
    new.id,
    display_name,
    new.raw_user_meta_data ->> 'avatar_url',
    nullif(btrim(coalesce(new.phone, '')), ''),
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
  'Creates the profile and default role for a new auth user. The display name is '
  'the provider-supplied name or the placeholder ''New member'' — never derived '
  'from the email or phone, because full_name is shown to counterparties '
  '(migrations 0031, 0041).';

-- ─── Slug generation, rebuilt on the shared helpers ──────────────────────────
create or replace function public.generate_scholar_slug(p_full_name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base text := public.slugify_name(p_full_name);
  v_slug text;
  v_n    int := 1;
begin
  -- Names in non-Latin scripts can reduce to nothing; an opaque slug beats a
  -- failed signup.
  if v_base = '' then
    v_base := public.opaque_scholar_slug();
  end if;

  v_slug := v_base;
  while exists (select 1 from public.scholars s where s.slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;

  return v_slug;
end;
$$;

-- ─── b. The guard ────────────────────────────────────────────────────────────
create or replace function public.enforce_slug_privacy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.slug_exposes_contact(new.slug, new.id) then
    raise exception 'scholar slug may not contain a phone number or email address'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

comment on function public.enforce_slug_privacy() is
  'BEFORE INSERT / UPDATE OF slug on scholars: refuses a slug that would publish '
  'the owner''s phone or email local part. Database-level so no writer can route '
  'around it. Migration 0041.';

drop trigger if exists scholars_slug_privacy on public.scholars;
create trigger scholars_slug_privacy
  before insert or update of slug on public.scholars
  for each row execute function public.enforce_slug_privacy();

-- ─── c. Re-derive a draft's slug from the typed name ─────────────────────────
-- Internal worker, keyed by id so the repair below can reuse it. Not callable
-- by clients: taking a user id as an argument is exactly the shape that must not
-- be exposed (CLAUDE.md — never take an owner id from input).
create or replace function public.rederive_draft_slug(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current   text;
  v_status    public.listing_status;
  v_published timestamptz;
  v_base      text;
  v_slug      text;
  v_n         int := 1;
begin
  select s.slug, s.status, s.published_at
    into v_current, v_status, v_published
    from public.scholars s
   where s.id = p_user_id
     for update;

  if not found then
    return null;
  end if;

  -- Once published, the URL is public and bookmarked; it never moves.
  if v_status <> 'draft' or v_published is not null then
    return v_current;
  end if;

  -- The signup placeholder is not a name; deriving `new-member-17` from it
  -- would be a slug that describes nobody.
  select case when p.full_name = 'New member' then ''
              else public.slugify_name(p.full_name) end
    into v_base
    from public.profiles p where p.id = p_user_id;
  v_base := coalesce(v_base, '');

  if v_base = '' or public.slug_exposes_contact(v_base, p_user_id) then
    -- Nothing usable to derive from. Keep the current slug if it is already
    -- safe (an opaque one, typically), otherwise mint an opaque one.
    if not public.slug_exposes_contact(v_current, p_user_id) then
      return v_current;
    end if;
    v_base := public.opaque_scholar_slug();
  end if;

  -- Already derived from this name (with or without a collision suffix): keep
  -- it, rather than renaming on every autosave of an unchanged name.
  if v_current = v_base or v_current ~ ('^' || v_base || '-[0-9]+$') then
    return v_current;
  end if;

  v_slug := v_base;
  while exists (select 1 from public.scholars s
                 where s.slug = v_slug and s.id <> p_user_id) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;

  update public.scholars set slug = v_slug where id = p_user_id;
  return v_slug;
end;
$$;

revoke execute on function public.rederive_draft_slug(uuid) from public, anon, authenticated;
grant execute on function public.rederive_draft_slug(uuid) to service_role;

-- The client-facing entry point: the caller's own row, identified by the JWT.
create or replace function public.refresh_draft_slug()
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  return public.rederive_draft_slug(auth.uid());
end;
$$;

revoke execute on function public.refresh_draft_slug() from public, anon;
grant execute on function public.refresh_draft_slug() to authenticated, service_role;

comment on function public.refresh_draft_slug() is
  'Re-derives the caller''s scholar slug from their current full_name while the '
  'profile is a never-published draft; a no-op afterwards. Falls back to an '
  'opaque slug when the name is empty or would expose a contact detail. '
  'Migration 0041.';

-- Execute grants for the helpers. Neither reveals anything about anybody.
revoke execute on function public.slugify_name(text) from public, anon;
grant execute on function public.slugify_name(text) to authenticated, service_role;
revoke execute on function public.opaque_scholar_slug() from public, anon;
grant execute on function public.opaque_scholar_slug() to authenticated, service_role;

-- ─── d. Repair ───────────────────────────────────────────────────────────────
-- Display names that are a phone number. Unambiguous: nobody's name is their
-- own number, so every match is the 0031 default.
update public.profiles p
   set full_name = 'New member'
  from auth.users u
 where u.id = p.id
   and length(regexp_replace(p.full_name, '[^0-9]', '', 'g')) >= 7
   and regexp_replace(p.full_name, '[^0-9+() -]', '', 'g') = p.full_name;

-- Display names that are the email local part, on accounts that never
-- completed onboarding — so nobody ever confirmed the value as their name. An
-- onboarded account submitted a form containing it, which makes it theirs.
update public.profiles p
   set full_name = 'New member'
  from auth.users u
 where u.id = p.id
   and p.onboarded_at is null
   and u.email is not null
   and p.full_name = split_part(u.email, '@', 1);

-- Never-published drafts whose slug exposes a contact detail. Safe to rename:
-- a draft has never had a public URL. Published rows are not touched here — a
-- live URL changing under its owner is a decision for a person, not a migration.
do $$
declare
  r record;
begin
  for r in
    select s.id from public.scholars s
     where s.status = 'draft' and s.published_at is null
       and public.slug_exposes_contact(s.slug, s.id)
  loop
    -- `rederive_draft_slug` keeps a safe current slug, so force the issue by
    -- first moving the row to an opaque one, then deriving from the name.
    update public.scholars set slug = public.opaque_scholar_slug() where id = r.id;
    perform public.rederive_draft_slug(r.id);
  end loop;
end;
$$;
