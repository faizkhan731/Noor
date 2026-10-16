-- ═════════════════════════════════════════════════════════════════════════════
-- 0038 · Administering cities
-- Source of truth: docs/04-data-model.md §18
--
-- `/admin/cities` — "toggle active cities, seed data" — is the last surface
-- `docs/10-dashboard-flows.md` §3 lists and the console did not have. Every other
-- admin screen reads data somebody else writes. This one writes **reference
-- data**, and until now `cities` was service-role-only: every row on the platform
-- came from `supabase/seed.sql` line 49 and nothing else could ever add one, so a
-- city missed at seed time could be added only by writing a migration.
--
-- That matters more than "a screen is missing", because since M10 the city tree is
-- a live public surface. `/[country]/[state]/[city]` and
-- `/[country]/[state]/[city]/[category]` are prerendered, listed in
-- `src/app/sitemap.ts` and interlinked from each city hub. **Adding a city creates
-- public pages; deactivating one removes them.**
--
-- ── Opening a write path moves the invariants into the database ──────────────
--
-- While `cities` was written only by a migration, four properties the application
-- depends on were held by code review. A form cannot be code-reviewed, so each one
-- becomes a constraint, a trigger or an index here. This is the whole reason the
-- migration is longer than the policy it exists to add.
--
--   1. **`slug` is globally unique.** `getCityBySlug()` looks a city up by slug
--      alone with `.maybeSingle()`, the search parameter is a bare `?city=<slug>`,
--      and the cache tag is `city:<slug>`. The table's only uniqueness was
--      `(state_id, slug)` — so two Aurangabads (Maharashtra and Bihar, both real)
--      were legal, and the second one would have made `maybeSingle()` fail with
--      PGRST116 for **both**: every request to either city page rendering "we do
--      not have that city", with nothing in the log and no row to blame. Enforced
--      now, while there are 31 cities and nothing to migrate.
--
--   2. **`slug` is a URL path segment.** A slug of `New Delhi` produces
--      `/india/delhi/New%20Delhi` in the sitemap, a canonical that does not match
--      the page and a cache tag with a space in it. A slug of `sitemap.xml` or `..`
--      is worse. The format CHECK is the substantive guard; the reserved-word CHECK
--      beside it is defence in depth, and it makes the property
--      `supabase/tests/taxonomy.test.sql` already asserts true *by construction*
--      rather than after the fact.
--
--   3. **`country_id` agrees with `state_id`.** Both are NOT NULL columns on the
--      row with no constraint between them, so a city in Uttar Pradesh could be
--      recorded as being in Pakistan — which would put it under the wrong
--      `/[country]/…` prefix, break `getCityBySlug()`'s state/country check (the
--      page renders "not found" for its own canonical URL) and quietly corrupt the
--      sitemap. A CHECK cannot express it (no subqueries), so it is a trigger,
--      which also covers the service role and psql rather than only this path.
--
--   4. **A city is deactivated, never deleted.** `scholars.city_id`,
--      `requests.city_id`, `bookings.seeker_city_id`, `profiles.city_id` and
--      `institutions.city_id` are all `on delete set null`, so deleting a city
--      silently un-locates every scholar in it — their profiles lose a location,
--      the trigger-maintained `scholar_count` goes with the row, and the SEO page
--      404s with no record of why. There is therefore **no DELETE policy and no
--      DELETE grant**: `is_active = false` takes the city out of the public tree
--      and off the sitemap while every reference survives, which is a reversible
--      operation and the one an administrator actually wants.
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── 1 · A globally unique slug ──────────────────────────────────────────────
-- Also the index `getCityBySlug()` never had: `unique (state_id, slug)` cannot
-- serve a lookup on `slug` alone, so every city page and every `city:<slug>` cache
-- fill was a sequential scan. Invisible at 31 rows; not at 5,000.
--
-- The composite unique constraint is deliberately kept rather than replaced. It is
-- the natural key of the row and it serves lookups within a state; this index adds
-- the stronger global property the URL space assumes.
create unique index cities_slug_uix on public.cities (slug);

-- ─── 2 · The slug is a path segment ──────────────────────────────────────────
-- `immutable` and reading no table, which is what makes it legal inside a CHECK
-- (see the note in AGENTS.md § Database). The list is the set of first-segment
-- routes plus the metadata files Next serves at the root. A city slug sits at
-- depth three, so none of these can shadow it *today* — stated plainly rather than
-- overclaimed. What the check buys is that a static sibling added under
-- `/[country]/[state]/` later cannot be shadowed by a row an admin already typed,
-- and that the same helper is available for `countries` and `states`, whose slugs
-- sit at depths one and two where the collision is immediate.
create or replace function public.is_reserved_path_slug(p_slug text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select lower(btrim(coalesce(p_slug, ''))) = any (array[
    '403', 'about', 'admin', 'api', 'auth', 'become-a-scholar', 'contact',
    'dashboard', 'faq', 'join', 'kitchen-sink', 'login', 'onboarding', 'pricing',
    'privacy', 'safeguarding', 'scholars', 'signup', 'terms',
    'favicon.ico', 'manifest.webmanifest', 'opengraph-image', 'robots.txt',
    'sitemap.xml', '_next', '_vercel'
  ]);
$$;

comment on function public.is_reserved_path_slug(text) is
  'True when a slug would collide with a route or metadata file Next serves. '
  'Immutable and table-free so it can be used in a CHECK constraint. Migration 0038.';

alter table public.cities
  -- Lower-case, digits and single interior hyphens. This is the constraint that
  -- actually stops `New Delhi`, `Delhi/`, `sitemap.xml`, `..`, `%2e%2e` and the
  -- empty string, because none of them match.
  add constraint cities_slug_is_path_segment
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 2 and 64),
  add constraint cities_slug_not_reserved
    check (not public.is_reserved_path_slug(slug)),
  -- The name is rendered as an `<h1>` and interpolated into every title, meta
  -- description and breadcrumb on the page. An empty one produces
  -- "Islamic scholars in " on a page that is in the sitemap.
  add constraint cities_name_present
    check (length(btrim(name)) between 2 and 80);

-- ─── 3 · country_id derives from state_id ────────────────────────────────────
-- A trigger rather than a check because the answer lives in another table. It
-- **overwrites** rather than validates: there is exactly one right answer, and
-- refusing the write would only teach the caller to send the value it is about to
-- be told anyway. `seed.sql` already derives it the same way (`select s.id,
-- s.country_id from public.states s`), so this makes the seed's behaviour the
-- table's behaviour.
create or replace function public.cities_derive_country()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_country_id int;
begin
  select s.country_id into v_country_id
    from public.states s
   where s.id = new.state_id;

  if v_country_id is null then
    -- The FK would catch this too, but with a message about a constraint name.
    raise exception 'city "%" references state_id % which does not exist', new.name, new.state_id
      using errcode = '23503';
  end if;

  new.country_id := v_country_id;
  return new;
end;
$$;

create trigger cities_derive_country_trg
  before insert or update of state_id, country_id on public.cities
  for each row execute function public.cities_derive_country();

-- ─── 4 · Who may write ───────────────────────────────────────────────────────
-- Read is `is_staff()`, write is `is_admin()`, and the split is the same one
-- `testimonials` makes (0006) for the same reason: a moderator handling a report
-- about a city page needs to see the row, including a deactivated one, and editing
-- the platform's geography is an editorial act rather than triage. The console
-- hides the controls from a moderator, but that is a courtesy — these policies are
-- what refuses the write.
--
-- `ref_read_cities` (0006, `for select to anon, authenticated using (is_active)`)
-- is untouched. Policies are permissive and OR together, so staff additionally see
-- inactive rows; nobody loses a read.
create policy cities_staff_read on public.cities
  for select to authenticated
  using (public.is_staff());

create policy cities_admin_insert on public.cities
  for insert to authenticated
  with check (public.is_admin());

create policy cities_admin_update on public.cities
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Deliberately no `for delete` policy. See point 4 in the header.

-- Staff read the geography they administer. Without these two, the admin list's
-- joins would silently *drop* any city whose state or country is deactivated —
-- a row that exists, is editable, and cannot be seen. Reference data with no
-- personal content in it, so there is nothing here to protect; the only thing
-- these add over `ref_read_states` / `ref_read_countries` is visibility of
-- `is_active = false`.
create policy states_staff_read on public.states
  for select to authenticated
  using (public.is_staff());

create policy countries_staff_read on public.countries
  for select to authenticated
  using (public.is_staff());

-- ─── 5 · Grants ──────────────────────────────────────────────────────────────
-- RLS and GRANT are independent gates and both are required (§9.1). SELECT is
-- already granted to `authenticated` by 0010; these are the two that were missing,
-- and without them every write above would fail with `permission denied for table
-- cities` while the policies looked correct.
--
-- No DELETE grant, matching the absence of a DELETE policy: either alone would be
-- enough to stop a delete, and having both means neither a stray policy nor a
-- stray grant can open it on its own.
grant insert, update on table public.cities to authenticated;

-- A `serial` primary key needs the sequence, or INSERT fails with `permission
-- denied for sequence cities_id_seq` — a failure that looks like an RLS problem and
-- is not. Same shape as `messages_id_seq` in 0010. The cost of granting it broadly
-- is that a signed-in user could burn sequence values; the consequence is gaps in
-- an integer id, which nothing depends on being dense.
grant usage on sequence public.cities_id_seq to authenticated;

-- ─── 6 · Reading the list ────────────────────────────────────────────────────
-- A function only because of `location`. It is a PostGIS geography, which PostgREST
-- returns as an opaque encoded string (the reason `prayer_cities()` exists at all,
-- 0019), so a plain select cannot give an edit form the latitude and longitude it
-- has to prefill. Everything else here is a column PostgREST could return.
--
-- **`security invoker`, deliberately** — the default, stated for emphasis because
-- every other reader function in this schema is `security definer`. Those exist to
-- reach data no policy exposes; this one has nothing to hide, so leaving it as
-- invoker keeps RLS the boundary and makes the guarantee testable from the outside:
-- a seeker calling this gets exactly the active cities `ref_read_cities` already
-- gives them, and `cities_staff_read` is provably what adds the inactive ones.
-- `supabase/tests/cities_admin.test.sql` asserts both halves.
create or replace function public.admin_list_cities(
  p_search text    default null,
  p_active boolean default null,
  p_limit  int     default 500
)
returns table (
  id            int,
  name          text,
  slug          text,
  state_id      int,
  state_name    text,
  state_slug    text,
  country_slug  text,
  population    int,
  scholar_count int,
  is_active     boolean,
  lat           double precision,
  lng           double precision
)
language sql
stable
set search_path = ''
as $$
  select c.id,
         c.name,
         c.slug,
         c.state_id,
         s.name,
         s.slug,
         co.slug,
         c.population,
         c.scholar_count,
         c.is_active,
         extensions.st_y(c.location::extensions.geometry),
         extensions.st_x(c.location::extensions.geometry)
    from public.cities c
    join public.states s     on s.id  = c.state_id
    join public.countries co on co.id = c.country_id
   where (p_search is null
          or c.name ilike '%' || btrim(p_search) || '%'
          or c.slug ilike '%' || btrim(p_search) || '%')
     and (p_active is null or c.is_active = p_active)
   -- Busiest first: the cities an administrator returns to are the ones with
   -- inventory, and an alphabetical list buries them behind Ahmedabad.
   order by c.scholar_count desc, c.population desc nulls last, c.name
   limit least(greatest(coalesce(p_limit, 500), 1), 1000);
$$;

revoke execute on function public.admin_list_cities(text, boolean, int) from public;
grant execute on function public.admin_list_cities(text, boolean, int)
  to authenticated, service_role;

-- ─── 7 · Writing one ─────────────────────────────────────────────────────────
-- One write path for both create and edit, for the reason two moderation paths in
-- this codebase drifted apart (H8): the second writer is the one that forgets the
-- cache invalidation, the coordinate handling or the trim.
--
-- `security invoker` again, so the INSERT and the UPDATE inside are checked against
-- `cities_admin_insert` / `cities_admin_update`. A moderator reaching this by hand
-- gets a row-level-security violation on insert and zero rows on update — the
-- database refusing, not this function deciding.
--
-- The form always sends every field, so this is a full replace rather than a patch.
-- That is what makes clearing a value possible (a city whose coordinates were wrong
-- can be given none, which removes it from the prayer picker) and it removes the
-- "null means leave alone" ambiguity that would otherwise make it impossible to
-- ever blank a population.
create or replace function public.admin_upsert_city(
  p_id         int              default null,   -- null ⇒ create
  p_state_id   int              default null,
  p_name       text             default null,
  p_slug       text             default null,
  p_population int              default null,
  p_lat        double precision default null,
  p_lng        double precision default null,
  p_is_active  boolean          default true
)
returns int
language plpgsql
set search_path = ''
as $$
declare
  v_id         int;
  v_country_id int;
  v_location   extensions.geography(Point, 4326);
begin
  if p_state_id is null then
    raise exception 'a city must belong to a state' using errcode = '23502';
  end if;

  -- Read through RLS: an admin sees every state (`states_staff_read`), a seeker
  -- sees only active ones, so a non-staff caller cannot even resolve the parent.
  select s.country_id into v_country_id
    from public.states s
   where s.id = p_state_id;

  if v_country_id is null then
    raise exception 'state_id % is not a state you can add a city to', p_state_id
      using errcode = '23503';
  end if;

  -- Both coordinates or neither. Half a position is not a position, and a city
  -- recorded at (0, lng) puts the prayer widget in the Gulf of Guinea and presents
  -- the result as local prayer times — the failure 0019 is explicit about.
  if (p_lat is null) <> (p_lng is null) then
    raise exception 'latitude and longitude must be given together' using errcode = '22023';
  end if;

  if p_lat is not null and (p_lat < -90 or p_lat > 90 or p_lng < -180 or p_lng > 180) then
    raise exception 'coordinates out of range: lat %, lng %', p_lat, p_lng
      using errcode = '22003';
  end if;

  if p_lat is not null then
    v_location := extensions.st_setsrid(
                    extensions.st_makepoint(p_lng, p_lat), 4326
                  )::extensions.geography;
  end if;

  if p_id is null then
    insert into public.cities
      (state_id, country_id, name, slug, population, location, is_active)
    values
      (p_state_id, v_country_id, btrim(p_name), lower(btrim(p_slug)),
       p_population, v_location, coalesce(p_is_active, true))
    returning cities.id into v_id;
  else
    update public.cities c
       set state_id   = p_state_id,
           country_id = v_country_id,
           name       = btrim(p_name),
           slug       = lower(btrim(p_slug)),
           population = p_population,
           location   = v_location,
           is_active  = coalesce(p_is_active, true)
     where c.id = p_id
    returning c.id into v_id;

    if v_id is null then
      -- Zero rows is either "no such city" or "RLS refused". Both are a refusal
      -- from the caller's point of view, and reporting success would tell an
      -- administrator the platform's geography had changed when it had not.
      raise exception 'city % was not updated — it does not exist, or the write was refused', p_id
        using errcode = '42501';
    end if;
  end if;

  return v_id;
end;
$$;

revoke execute on function
  public.admin_upsert_city(int, int, text, text, int, double precision, double precision, boolean)
  from public;
grant execute on function
  public.admin_upsert_city(int, int, text, text, int, double precision, double precision, boolean)
  to authenticated, service_role;

comment on function public.admin_upsert_city(int, int, text, text, int, double precision, double precision, boolean) is
  'Create or replace one city. security INVOKER: authorised by cities_admin_insert / '
  'cities_admin_update, not by this function. Migration 0038, docs/04 §18.';
