-- ═════════════════════════════════════════════════════════════════════════════
-- 0049 · Google Meet lessons (ADR-015)
--
-- A teacher connects their own Google account once; "Start video lesson" then
-- creates a Meet link through the Calendar API with that account, and the link is
-- stored against the booking so both people see "Join Google Meet".
--
-- Two tables, and the reason for each shape matters more than the columns:
--
--  google_connections — the teacher's refresh token, AES-256-GCM encrypted by the
--    application (src/lib/google/crypto.ts) before it is written. It is a
--    long-lived credential to someone's Google account, so NO client role can reach
--    the table at all: RLS on, no policy, no grant to anon/authenticated. Only the
--    service role reads it. Owners learn *whether* they are connected through
--    `my_google_connection()`, whose boolean return type cannot express the token.
--    Same pattern as `booking_nudges` (0045), listed in rls_coverage.test.sql.
--
--  booking_meetings — the created Meet URL, in its own table rather than a column
--    on `bookings`. `bookings` is table-level UPDATE for `authenticated`, policed
--    per row (0006): a party may write ANY column of their own booking, so a
--    `meeting_url` column would let the teacher point both people at an arbitrary
--    URL. Here the parties get SELECT and nothing else; only the server action
--    (service role) writes, and a CHECK refuses anything but a Meet URL.
-- ═════════════════════════════════════════════════════════════════════════════

create table public.google_connections (
  user_id           uuid primary key references public.profiles(id) on delete cascade,
  -- `v1.<iv>.<ciphertext>.<tag>`, all base64url. Opaque to the database.
  refresh_token_enc text not null
                      check (refresh_token_enc like 'v1.%' and length(refresh_token_enc) <= 4096),
  -- `invalid` once Google reports invalid_grant (revoked, or expired in Testing mode).
  status            text not null default 'active' check (status in ('active', 'invalid')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

comment on table public.google_connections is
  'A teacher''s encrypted Google refresh token (ADR-015). Server-only: no policy, no '
  'grant to anon/authenticated. Read and written by service_role.';

alter table public.google_connections enable row level security;

-- No policy, deliberately. Listed in the service-role-only set in rls_coverage.test.sql.
grant select, insert, update, delete on public.google_connections to service_role;

-- Owners may ask "am I connected?" and nothing more. SECURITY DEFINER because the
-- caller has no privilege on the table; the return type is a boolean, so the token
-- cannot be returned however the body changes.
create or replace function public.my_google_connection()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.google_connections g
     where g.user_id = (select auth.uid()) and g.status = 'active'
  );
$$;

revoke execute on function public.my_google_connection() from public, anon;
grant execute on function public.my_google_connection() to authenticated, service_role;

comment on function public.my_google_connection() is
  'True when the caller has a working Google connection. Returns a boolean so the '
  'encrypted token can never be expressed by it.';

-- An erased account keeps its profile row (0024), so ON DELETE CASCADE never fires;
-- drop the credential at the moment of erasure instead.
create or replace function public.drop_google_connection_on_erasure()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.google_connections where user_id = new.id;
  return new;
end;
$$;

revoke execute on function public.drop_google_connection_on_erasure() from public, anon, authenticated;

create trigger profiles_drop_google_connection
  after update of deleted_at on public.profiles
  for each row
  when (new.deleted_at is not null and old.deleted_at is null)
  execute function public.drop_google_connection_on_erasure();

-- ─── The link ────────────────────────────────────────────────────────────────
create table public.booking_meetings (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  provider   text not null default 'google-meet' check (provider = 'google-meet'),
  url        text not null check (url ~ '^https://meet\.google\.com/[a-z0-9-]+$'),
  created_at timestamptz not null default now()
);

comment on table public.booking_meetings is
  'The Google Meet link created for a booking (ADR-015). Parties may read; only the '
  'server (service_role) writes, so a teacher cannot set an arbitrary URL.';

alter table public.booking_meetings enable row level security;

create policy booking_meetings_party_read on public.booking_meetings
  for select to authenticated
  using (
    exists (
      select 1 from public.bookings b
       where b.id = booking_meetings.booking_id
         and (b.seeker_id = (select auth.uid())
              or b.scholar_id = (select auth.uid())
              or public.is_staff())
    )
  );

grant select on public.booking_meetings to authenticated;
grant select, insert, update, delete on public.booking_meetings to service_role;
