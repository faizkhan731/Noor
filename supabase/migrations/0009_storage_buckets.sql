-- ═════════════════════════════════════════════════════════════════════════════
-- 0009 · Storage buckets
-- Source of truth: docs/04-data-model.md §9 "Storage buckets"
--
-- Path convention for every bucket: {user_id}/{filename}. The owner check is
-- therefore `(storage.foldername(name))[1] = auth.uid()::text`, which is why the
-- uid must be the FIRST path segment — a flat namespace would make per-user
-- authorisation impossible to express.
-- ═════════════════════════════════════════════════════════════════════════════

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152,
   array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('scholar-media', 'scholar-media', true, 10485760,
   array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  -- PRIVATE. Certificates and government ID. Reachable only by the owner and
  -- staff, always through a signed URL of ≤60s. Never public, never CDN-cached
  -- (PRD TS-6).
  ('sanad-documents', 'sanad-documents', false, 10485760,
   array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- ─── avatars (public read, owner write) ──────────────────────────────────────
create policy "avatars public read"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'avatars');

create policy "avatars owner insert"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "avatars owner update"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "avatars owner delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ─── scholar-media (public read, owner write) ────────────────────────────────
create policy "scholar media public read"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'scholar-media');

create policy "scholar media owner write"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'scholar-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "scholar media owner modify"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'scholar-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "scholar media owner delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'scholar-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ─── sanad-documents (owner + staff only; NO anon policy anywhere) ───────────
create policy "sanad documents owner or staff read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'sanad-documents'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.is_staff()
    )
  );

create policy "sanad documents owner insert"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'sanad-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- No UPDATE policy: a submitted document is immutable. Replacing one means
-- deleting it and uploading again, so the verification trail cannot be
-- rewritten underneath a reviewer who has already looked at it.
create policy "sanad documents owner delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'sanad-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
