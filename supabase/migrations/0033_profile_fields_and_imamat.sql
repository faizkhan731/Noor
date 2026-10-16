-- ═════════════════════════════════════════════════════════════════════════════
-- 0033 · Fields the registration forms ask for but the schema could not hold
-- Source of truth: docs/04-data-model.md §2, §4
--
-- Three groups:
--   1. Private contact/location on `profiles` — self-read only.
--   2. Public, filterable facts on `scholars` — imamat, coarse availability,
--      highest Islamic qualification.
--   3. A `noorani-qaida` service, which the "Can teach" list asks for and the
--      catalogue did not have.
--
-- WHERE THE ADDRESS GOES, AND WHY IT MATTERS
--
-- A street address is not on `scholars`. `scholars_public_read` grants `anon`
-- SELECT on that table for any listed row, so a column added there is a column
-- published to the internet — the RLS policy does not know the difference
-- between a headline and a home address. It goes on `profiles`, next to `phone`,
-- behind `profiles_select_self`, and it is returned by no public function.
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── 1 · Private, on profiles ────────────────────────────────────────────────
alter table public.profiles
  add column address_line text check (length(address_line) <= 300),
  add column city_id    int references public.cities(id)    on delete set null,
  add column state_id   int references public.states(id)    on delete set null,
  add column country_id int references public.countries(id) on delete set null;

comment on column public.profiles.address_line is
  'Street address. As private as `phone`: never rendered publicly, never in the '
  'return type of any public function. Lives here rather than on `scholars` '
  'because that table has an anon read policy (migration 0033).';

-- The seeker's own location, which the request composer defaults from and the
-- board matches on. Scholars keep their *public* location on `scholars.city_id`;
-- the two are deliberately separate, because where you teach and where you live
-- are not the same fact.
create index profiles_city_ix on public.profiles (city_id) where city_id is not null;

-- ─── 2 · Public, on scholars ─────────────────────────────────────────────────
alter table public.scholars
  -- "Can you do Imamat?" — a distinct question from holding the title `imam`.
  -- The title is a credential; this is an offer, and a Hafiz with no imam title
  -- may well lead Tarawih.
  add column does_imamat boolean not null default false,

  -- Coarse availability, in the vocabulary the form uses. NOT a replacement for
  -- `availability_rules`, which stays authoritative for the weekday grid — this
  -- is the filterable summary, and a scholar who fills in neither is treated as
  -- "ask me" rather than "never available".
  add column available_times public.time_of_day[] not null default '{}',

  add column highest_qualification text check (length(highest_qualification) <= 160);

comment on column public.scholars.available_times is
  'Coarse morning/afternoon/evening/night buckets for filtering. '
  'availability_rules remains the precise, weekday-aware source.';

create index scholars_imamat_ix on public.scholars (does_imamat)
  where status = 'listed' and does_imamat;

-- GIN so `available_times && '{evening}'` uses an index rather than a seq scan
-- once the directory is large.
create index scholars_times_gix on public.scholars using gin (available_times);

-- ─── 3 · The missing service ─────────────────────────────────────────────────
insert into public.services (slug, name, description, category, involves_minors, default_mode, sort_order)
values (
  'noorani-qaida',
  'Noorani Qaida',
  'The first book of Qur’anic reading: letters, joining and pronunciation.',
  'teaching',
  true,
  'both',
  4
)
on conflict (slug) do nothing;

-- ─── 4 · Admin hears about every new teacher ─────────────────────────────────
-- Fires on the *role grant*, not on the `scholars` row: the role is the moment a
-- person declares themselves a teacher, whereas the scholars row is created
-- lazily by whichever onboarding step they happen to open first.
--
-- Recipients are resolved from `user_roles` rather than a hardcoded list, so
-- adding an admin next month does not require a migration.
create or replace function public.notify_admins_of_new_scholar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if new.role <> 'scholar' then
    return null;
  end if;

  select coalesce(nullif(btrim(p.full_name), ''), 'A new user')
    into v_name
    from public.profiles p where p.id = new.user_id;

  insert into public.notifications (user_id, kind, title, body, url, data)
  select ur.user_id,
         'system',
         'New teacher registration',
         v_name || ' has registered as a teacher.',
         '/admin/users?role=scholar',
         jsonb_build_object('scholarId', new.user_id)
    from public.user_roles ur
   where ur.role in ('admin', 'moderator');

  return null;
end;
$$;

create trigger user_roles_notify_admins
  after insert on public.user_roles
  for each row execute function public.notify_admins_of_new_scholar();

-- ─── 5 · Search learns the two new filters ───────────────────────────────────
-- DROP then CREATE, not CREATE OR REPLACE: both the argument list and the return
-- type change, and `create or replace` cannot alter either. Replacing with a
-- longer argument list would in fact succeed — by creating a second overload —
-- and then every existing call would be ambiguous. Dropping first is what makes
-- this a change rather than a fork.
drop function if exists public.search_scholars(
  text, int, int, int, public.scholar_title[], int[], int[], int, boolean,
  boolean, boolean, public.teaches_gender_t, text, text, bigint,
  public.rate_period, numeric, double precision, double precision, int,
  text, int, int
);

create function public.search_scholars(
  p_query            text                    default null,
  p_city_id          int                     default null,
  p_state_id         int                     default null,
  p_country_id       int                     default null,
  p_titles           public.scholar_title[]  default null,
  p_service_ids      int[]                   default null,
  p_language_ids     int[]                   default null,
  p_min_experience   int                     default null,
  p_verified_only    boolean                 default false,
  p_online           boolean                 default null,
  p_offline          boolean                 default null,
  p_teaches_gender   public.teaches_gender_t default null,
  p_maslak           text                    default null,
  p_madhhab          text                    default null,
  p_salary_max_minor bigint                  default null,
  p_salary_period    public.rate_period      default null,
  p_min_rating       numeric                 default null,
  p_lat              double precision        default null,
  p_lng              double precision        default null,
  p_radius_km        int                     default null,
  p_sort             text                    default 'relevance',
  p_limit            int                     default 24,
  p_offset           int                     default 0,
  -- New in 0033.
  p_imamat_only      boolean                 default false,
  p_times            public.time_of_day[]    default null
)
returns table (
  id                 uuid,
  slug               text,
  full_name          text,
  avatar_url         text,
  headline           text,
  city_name          text,
  state_name         text,
  titles             public.scholar_title[],
  languages          text[],
  years_experience   smallint,
  rating_avg         numeric,
  rating_count       int,
  verification_level public.verification_level,
  verified_at        timestamptz,
  teaches_online     boolean,
  teaches_offline    boolean,
  teaches_gender     public.teaches_gender_t,
  salary_min_minor   bigint,
  salary_max_minor   bigint,
  salary_currency    char(3),
  salary_period      public.rate_period,
  is_featured        boolean,
  distance_km        double precision,
  does_imamat        boolean,
  available_times    public.time_of_day[],
  total_count        bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query
    with origin as (
      select case
               when p_lat is null or p_lng is null then null
               else extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
             end as pt
    ),
    base as (
      select s.*,
             p.full_name,
             p.avatar_url,
             c.name  as city_name,
             st.name as state_name,
             case when o.pt is not null and s.location is not null
                  then extensions.st_distance(s.location, o.pt) / 1000.0
             end as distance_km
        from public.scholars s
        join public.profiles p  on p.id = s.id
        cross join origin o
        left join public.cities c  on c.id  = s.city_id
        left join public.states st on st.id = s.state_id
       where s.status = 'listed'
         and p.deleted_at is null
         and (p_city_id    is null or s.city_id    = p_city_id)
         and (p_state_id   is null or s.state_id   = p_state_id)
         and (p_country_id is null or s.country_id = p_country_id)
         and (p_min_experience is null or s.years_experience >= p_min_experience)
         and (not p_verified_only or s.verification_level >= 'document_verified')
         and (p_online  is null or s.teaches_online  = p_online)
         and (p_offline is null or s.teaches_offline = p_offline)
         and (not p_imamat_only or s.does_imamat)
         -- An empty `available_times` means "not stated", which must not be read
         -- as "never available" — a scholar who skipped the question would
         -- otherwise vanish from every time-filtered search.
         and (p_times is null or s.available_times = '{}' or s.available_times && p_times)
         -- A scholar who teaches 'both' satisfies a request for either.
         and (p_teaches_gender is null or s.teaches_gender in (p_teaches_gender, 'both'))
         and (p_maslak  is null or s.maslak = p_maslak)
         and (p_madhhab is null or s.fiqh_madhhab = p_madhhab)
         and (p_min_rating is null or s.rating_avg >= p_min_rating)
         and (p_salary_period is null or s.salary_period = p_salary_period)
         and (p_salary_max_minor is null or s.salary_min_minor is null
              or s.salary_min_minor <= p_salary_max_minor)
         and (o.pt is null or p_radius_km is null or s.location is null
              or extensions.st_dwithin(s.location, o.pt, p_radius_km * 1000))
         and (
           p_query is null
           or s.search_vector @@ plainto_tsquery('simple', p_query)
           or p.full_name ilike '%' || p_query || '%'
         )
         and (p_titles is null or exists (
               select 1 from public.scholar_titles t
                where t.scholar_id = s.id and t.title = any (p_titles)))
         -- PRD TS-2: a service flagged `involves_minors` only counts as offered
         -- once the scholar reaches document_verified. Enforced here, in the one
         -- read path every search goes through, rather than in whichever UI
         -- happens to render the result.
         and (p_service_ids is null or exists (
               select 1 from public.scholar_services ss
                 join public.services sv on sv.id = ss.service_id
                where ss.scholar_id = s.id
                  and ss.service_id = any (p_service_ids)
                  and ss.is_active
                  and (not sv.involves_minors
                       or s.verification_level >= 'document_verified')))
         and (p_language_ids is null or exists (
               select 1 from public.scholar_languages sl
                where sl.scholar_id = s.id and sl.language_id = any (p_language_ids)))
    ),
    scored as (
      select b.*,
  -- ═══ RANKING EXPRESSION START ════════════════════════════════════════════════
  -- `maslak` and `fiqh_madhhab` are deliberately ABSENT from every line between
  -- these markers. Noor takes no sectarian position, and this is asserted by
  -- supabase/tests/ranking_neutrality.test.sql, which extracts exactly this span
  -- from the function body and fails the build if either column appears in it
  -- (PRD TS-4).
             (b.is_featured::int * 40)
           + (case b.verification_level
                when 'institution_endorsed' then 30
                when 'document_verified'    then 25
                when 'id_verified'          then 10
                else 0 end)
           + least(b.rating_avg * 6, 30)
           + least(b.rating_count, 10)
           + (b.completion_score / 10.0)
           -- Recency of activity, capped: a scholar who has not logged in for six
           -- months should rank below one who replies, but never fall off entirely.
           - least(extract(day from now() - coalesce(b.last_active_at, b.created_at)) / 10.0, 15)
             as rank_score
  -- ═══ RANKING EXPRESSION END ══════════════════════════════════════════════════
        from base b
    ),
    ranked as (
      -- Scoring lives one level up because PostgreSQL only accepts a bare output
      -- alias as an ORDER BY item, never inside an expression: `order by
      -- case when ... then rank_score end` does not compile. A real column does.
      select s.*,
             count(*) over () as total_count
        from scored s
       order by
         case when p_sort = 'relevance'  then s.rank_score       end desc nulls last,
         case when p_sort = 'rating'     then s.rating_avg       end desc nulls last,
         case when p_sort = 'experience' then s.years_experience end desc nulls last,
         case when p_sort = 'recent'     then s.published_at     end desc nulls last,
         case when p_sort = 'distance'   then s.distance_km      end asc  nulls last,
         s.id
       limit least(greatest(p_limit, 1), 48)
      offset greatest(p_offset, 0)
    )
    -- Only now, on at most 48 rows, are the per-scholar arrays worth fetching.
    select r.id,
           r.slug,
           r.full_name,
           r.avatar_url,
           r.headline,
           r.city_name,
           r.state_name,
           array(select t.title from public.scholar_titles t
                  where t.scholar_id = r.id order by t.title),
           array(select l.name from public.scholar_languages sl
                  join public.languages l on l.id = sl.language_id
                 where sl.scholar_id = r.id order by l.name),
           r.years_experience,
           r.rating_avg,
           r.rating_count,
           r.verification_level,
           r.verified_at,
           r.teaches_online,
           r.teaches_offline,
           r.teaches_gender,
           r.salary_min_minor,
           r.salary_max_minor,
           r.salary_currency,
           r.salary_period,
           r.is_featured,
           r.distance_km,
           r.does_imamat,
           r.available_times,
           r.total_count
      from ranked r
     -- Restated because a CTE gives its consumer no ordering guarantee. The score
     -- itself is computed once, above.
     order by
       case when p_sort = 'relevance'  then r.rank_score       end desc nulls last,
       case when p_sort = 'rating'     then r.rating_avg       end desc nulls last,
       case when p_sort = 'experience' then r.years_experience end desc nulls last,
       case when p_sort = 'recent'     then r.published_at     end desc nulls last,
       case when p_sort = 'distance'   then r.distance_km      end asc  nulls last,
       r.id;
end;
$$;

revoke execute on function public.search_scholars from public;
grant execute on function public.search_scholars to anon, authenticated, service_role;

comment on function public.search_scholars is
  'Single public read path for scholar data. Column list excludes phone/email by construction (PRD TS-1). Ranking excludes maslak/madhhab (PRD TS-4). Pages before expanding per-row arrays (0021). PL/pgSQL so the planner sees real arguments (0022). Imamat and time-of-day filters added in 0033.';

-- ─── 6 · The public profile carries the three new facts ──────────────────────
-- Same reason as above: the return type changes, so the old one is dropped
-- rather than replaced.
--
-- Note what is still absent, and must stay absent: `phone`, `date_of_birth`,
-- `address_line`. This function is one of the two places public scholar data
-- leaves the database, and its column list is the enforcement (PRD TS-1).
--
-- Rebuilt from 0030's body, not 0008's. A drop-and-recreate that starts from the
-- wrong ancestor silently *removes* whatever a later migration added — the first
-- attempt at this dropped `marital_status`, and `marital_status.test.sql` is what
-- caught it. When recreating a function, diff against the newest definition.
drop function if exists public.scholar_public_profile(text);

create function public.scholar_public_profile(p_slug text)
returns table (
  id                    uuid,
  slug                  text,
  full_name             text,
  avatar_url            text,
  headline              text,
  bio                   text,
  gender                public.gender_t,
  marital_status        public.marital_status_t,
  city_name             text,
  state_name            text,
  country_name          text,
  years_experience      smallint,
  can_relocate          boolean,
  teaches_online        boolean,
  teaches_offline       boolean,
  teaches_gender        public.teaches_gender_t,
  maslak                text,
  fiqh_madhhab          text,
  salary_min_minor      bigint,
  salary_max_minor      bigint,
  salary_currency       char(3),
  salary_period         public.rate_period,
  video_intro_url       text,
  verification_level    public.verification_level,
  verified_at           timestamptz,
  rating_avg            numeric,
  rating_count          int,
  completed_bookings    int,
  response_rate         numeric,
  published_at          timestamptz,
  does_imamat           boolean,
  available_times       public.time_of_day[],
  highest_qualification text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.slug, p.full_name, p.avatar_url, s.headline, s.bio,
         p.gender, p.marital_status,
         c.name, st.name, co.name,
         s.years_experience, s.can_relocate, s.teaches_online, s.teaches_offline,
         s.teaches_gender, s.maslak, s.fiqh_madhhab,
         s.salary_min_minor, s.salary_max_minor, s.salary_currency, s.salary_period,
         s.video_intro_url, s.verification_level, s.verified_at,
         s.rating_avg, s.rating_count, s.completed_bookings, s.response_rate,
         s.published_at,
         s.does_imamat, s.available_times, s.highest_qualification
    from public.scholars s
    join public.profiles p on p.id = s.id
    left join public.cities c     on c.id  = s.city_id
    left join public.states st    on st.id = s.state_id
    left join public.countries co on co.id = s.country_id
   where s.slug = p_slug
     and s.status = 'listed'
     and p.deleted_at is null;
$$;

revoke execute on function public.scholar_public_profile from public;
grant execute on function public.scholar_public_profile to anon, authenticated, service_role;

comment on function public.scholar_public_profile is
  'The public profile read path. Deliberately cannot return phone, email, date '
  'of birth or address — the column list is the privacy boundary (PRD TS-1).';

-- ─── 7 · Completion counts imamat and availability ───────────────────────────
-- The score decides what may be published; leaving these out would let a
-- profile reach 60 percent while answering neither of the two questions a
-- masjid committee actually asks.
--
-- Deliberately NOT re-weighted: the existing bands are load-bearing (the publish
-- threshold is 60 and the trigger recomputes against it), so this adds nothing
-- to the total and simply makes the availability band reachable two ways — by
-- filling in the weekday grid, or by ticking the coarse buckets. A scholar on a
-- phone should not have to build a timetable to publish.
create or replace function public.compute_completion_score(p_scholar_id uuid)
returns smallint
language sql
stable
security definer
set search_path = ''
as $$
  select least(100, greatest(0,
      (case when p.avatar_url is not null then 10 else 0 end)
    + (case when s.headline is not null and length(coalesce(s.bio, '')) >= 200 then 15 else 0 end)
    + (case when exists (select 1 from public.scholar_titles t where t.scholar_id = s.id) then 10 else 0 end)
    + (case when exists (select 1 from public.scholar_institutions i
                          where i.scholar_id = s.id and i.from_year is not null) then 10 else 0 end)
    + (case when exists (select 1 from public.scholar_languages l where l.scholar_id = s.id) then 5 else 0 end)
    + (case when exists (select 1 from public.scholar_services v
                          where v.scholar_id = s.id and v.rate_min_minor is not null) then 15 else 0 end)
    + (case when s.city_id is not null and (s.teaches_online or s.teaches_offline) then 10 else 0 end)
    + (case when cardinality(s.available_times) > 0
              or exists (select 1 from public.availability_rules a
                          where a.scholar_id = s.id and a.is_active) then 10 else 0 end)
    + (case when exists (select 1 from public.documents d where d.owner_id = s.id) then 10 else 0 end)
    + (case when s.video_intro_url is not null then 5 else 0 end)
  ))::smallint
  from public.scholars s
  join public.profiles p on p.id = s.id
 where s.id = p_scholar_id;
$$;

-- 0014's lesson: a REVOKE ... FROM PUBLIC needs the service_role grant restated
-- in the same migration. `create or replace` resets the ACL, so restate both.
revoke execute on function public.compute_completion_score(uuid) from public, anon;
grant execute on function public.compute_completion_score(uuid) to authenticated, service_role;
