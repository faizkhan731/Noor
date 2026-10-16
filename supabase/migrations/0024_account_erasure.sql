-- ═════════════════════════════════════════════════════════════════════════════
-- 0024 · Account erasure
--
-- `profiles.deleted_at` has existed since 0002 and nothing ever set it. This is
-- the deletion path the roadmap called for (M8) and the DPDP Act 2023 requires.
--
-- ── The row survives; the person does not ────────────────────────────────────
--
-- `reviews.author_id` and `bookings.seeker_id` are ON DELETE CASCADE. Deleting a
-- profile row would therefore take with it every review that person wrote and
-- every booking they were part of — including the scholar's side of a completed
-- engagement, and the rating another scholar's livelihood rests on.
--
-- Two consequences follow, and both are deliberate:
--
--   1. **Deleting your account must not be a way to erase criticism.** A one-star
--      review, once written about a real completed engagement, is not the
--      author's to withdraw by closing their account.
--   2. **A counterparty's records are theirs.** The scholar who taught for six
--      months keeps that history when the seeker leaves.
--
-- So erasure overwrites the personal data *in place* and leaves an anonymous
-- tombstone holding the foreign keys. Nothing identifying remains, which is what
-- the right to erasure actually asks for — not that the row number disappears.
--
-- ── What happens to what ─────────────────────────────────────────────────────
--
--   erased    profiles PII, auth email/phone/metadata, avatar, documents,
--             notifications, bookmarks, saved searches, scholar bio and slug
--   retained  reviews, bookings, messages, booking_events, audit_log
--   retained  **reports** — safeguarding material is never erased on request.
--             `reports.reporter_id` is already ON DELETE SET NULL, so the report
--             survives with the reporter detached.
--
-- ── Sign-in ──────────────────────────────────────────────────────────────────
--
-- `auth.users` is kept for the same FK reason, so it must be made unusable:
-- the email is replaced with an address at `.invalid` (RFC 2606 — a TLD
-- guaranteed never to resolve, so the row can never collide with or impersonate
-- a real address), the password is scrambled, identities are dropped and the
-- account is banned. Freeing the original email also lets someone sign up again
-- later, which they are entitled to do.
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
           slug = 'deleted-' || v_short,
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

comment on function public.erase_account is
  'Erases personal data in place, keeping the row as an anonymous tombstone so reviews, bookings and safeguarding reports survive. service_role only — user-initiated erasure goes through erase_my_account().';

-- ─── Self-service ────────────────────────────────────────────────────────────
-- Separate entry point rather than an `auth.uid() = p_user_id or is_staff()`
-- branch inside the one above: a function that takes no id cannot be pointed at
-- somebody else's account, however it is called.
create or replace function public.erase_my_account()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  -- Staff cannot erase themselves from the app. An admin account disappearing
  -- takes its audit trail's actor with it, and losing the last admin locks
  -- everyone out of the verification queue. Removing staff is a deliberate,
  -- two-person operation.
  if public.is_staff() then
    raise exception 'staff accounts are removed by an administrator, not self-service'
      using errcode = '42501';
  end if;

  return public.erase_account(v_uid);
end;
$$;

revoke execute on function public.erase_my_account() from public, anon;
grant execute on function public.erase_my_account() to authenticated, service_role;
