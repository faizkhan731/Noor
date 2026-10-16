-- ═════════════════════════════════════════════════════════════════════════════
-- 0044 · Erasure tombstone slugs survive the 0041 slug-privacy guard
--
-- `erase_account()` (0024) renames an erased scholar's slug to
-- `deleted-<first 12 hex chars of the id>`. 0041 added `scholars_slug_privacy`,
-- which refuses any slug containing a run of seven or more digits, because that
-- is the shape of a phone number. Twelve hex characters are all digits often
-- enough to matter (every seeded `11111111-…` id, and a few percent of random
-- ones), so erasing such a scholar raised 23514 and rolled the whole erasure
-- back — the account could not be deleted.
--
-- The tombstone keeps the same 12 characters, with digits mapped to letters the
-- way `opaque_scholar_slug()` does. It is still unique per id (the mapping is a
-- bijection on the digit set and leaves a–f alone, so `ghijkmnpqr` cannot
-- collide with them), still recognisably a tombstone, and carries no digit run.
-- Only the slug line changes; the body is otherwise 0024's, verbatim.
-- ═════════════════════════════════════════════════════════════════════════════

create or replace function public.erase_account(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_paths     text[];
  v_is_scholar boolean;
  v_short     text := substr(replace(p_user_id::text, '-', ''), 1, 12);
begin
  if p_user_id is null then
    raise exception 'erase_account requires a user id';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'no such profile' using errcode = '02000';
  end if;

  -- Idempotent: erasing twice must not raise, must not double-audit, and must
  -- not overwrite the first erasure's timestamp.
  if exists (select 1 from public.profiles where id = p_user_id and deleted_at is not null) then
    return jsonb_build_object('already_erased', true, 'storage_paths', '[]'::jsonb);
  end if;

  v_is_scholar := exists (select 1 from public.scholars where id = p_user_id);

  -- Storage objects live outside Postgres, so the paths are returned for the
  -- caller to delete. Collected before the rows go.
  select coalesce(array_agg(d.storage_path), '{}') into v_paths
    from public.documents d where d.owner_id = p_user_id;

  delete from public.documents where owner_id = p_user_id;

  -- Purely personal, with no counterparty interest in any of it.
  delete from public.notifications  where user_id = p_user_id;
  delete from public.bookmarks      where user_id = p_user_id;
  delete from public.saved_searches where user_id = p_user_id;

  -- The public listing must go, and the slug is released so it can be reused.
  if v_is_scholar then
    update public.scholars
       set status = 'unlisted',
           published_at = null,
           slug = 'deleted-' || translate(v_short, '0123456789', 'ghijkmnpqr'),
           headline = null,
           bio = null,
           video_intro_url = null,
           location = null,
           verification_level = 'unverified',
           verified_at = null
     where id = p_user_id;
  end if;

  update public.profiles
     set full_name = 'Deleted account',   -- NOT NULL, and length >= 2
         display_name = null,
         avatar_url = null,
         phone = null,
         phone_verified = false,
         date_of_birth = null,
         gender = null,
         deleted_at = now()
   where id = p_user_id;

  -- Roles go with the account; a re-registration starts from nothing.
  delete from public.user_roles where user_id = p_user_id;

  -- Make the credential unusable without dropping the row the FKs depend on.
  -- `.invalid` is reserved by RFC 2606 and can never be a real address.
  update auth.users
     set email = 'deleted-' || v_short || '@deleted.invalid',
         phone = null,
         encrypted_password = null,
         raw_user_meta_data = '{}'::jsonb,
         raw_app_meta_data = '{}'::jsonb,
         email_confirmed_at = null,
         phone_confirmed_at = null,
         banned_until = 'infinity'::timestamptz,
         updated_at = now()
   where id = p_user_id;

  -- Without this an OAuth identity would still resolve to the account.
  delete from auth.identities where user_id = p_user_id;
  delete from auth.sessions   where user_id = p_user_id;

  -- The audit row records that an erasure happened and carries no personal data
  -- itself — recording what was erased would defeat the erasure.
  insert into public.audit_log (actor_id, action, subject_type, subject_id, after)
  values (
    (select auth.uid()),
    'account.erased',
    'profile',
    p_user_id::text,
    jsonb_build_object('was_scholar', v_is_scholar, 'documents_removed', cardinality(v_paths))
  );

  return jsonb_build_object(
    'already_erased', false,
    'was_scholar', v_is_scholar,
    'storage_paths', to_jsonb(v_paths)
  );
end;
$$;

revoke execute on function public.erase_account(uuid) from public, anon, authenticated;
grant execute on function public.erase_account(uuid) to service_role;

-- The guard itself: exempt exactly the erasure tombstone. Its 12 letters are
-- derived from the account id, never from the email or phone, so the email
-- local-part check could only ever produce a false positive here — and a false
-- positive would roll back an erasure the user is entitled to. Twelve letters
-- from a–r carry no digits, so the phone checks have nothing to find either.
create or replace function public.enforce_slug_privacy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.slug ~ '^deleted-[a-r]{12}$' then
    return new;
  end if;
  if public.slug_exposes_contact(new.slug, new.id) then
    raise exception 'scholar slug may not contain a phone number or email address'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
