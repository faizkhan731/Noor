-- ═════════════════════════════════════════════════════════════════════════════
-- 0008 · Public read surface
-- Source of truth: docs/04-data-model.md §10
--
-- One RPC rather than PostgREST filter chains, because the filter set spans six
-- tables and needs a ranking expression PostgREST cannot express (docs/05 D5).
--
-- SECURITY DEFINER is safe and deliberate here: the function hard-codes
-- `status = 'listed'` and returns a whitelisted column list that CANNOT include
-- profiles.phone or auth.users.email. It is the single public read path for
-- scholar data (PRD TS-1).
-- ═════════════════════════════════════════════════════════════════════════════

create or replace function public.search_scholars(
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
  -- Budget is meaningless without a period: ₹600/hour and ₹15,000/month are not
  -- comparable, and filtering "under ₹15,000" across both would silently mix
  -- them. The two parameters are always supplied together by the UI.
  p_salary_period    public.rate_period      default null,
  p_min_rating       numeric                 default null,
  p_lat              double precision        default null,
  p_lng              double precision        default null,
  p_radius_km        int                     default null,
  p_sort             text                    default 'relevance',
  p_limit            int                     default 24,
  p_offset           int                     default 0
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
  total_count        bigint
)
language sql
stable
security definer
set search_path = ''
as $$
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
  )
  select b.id,
         b.slug,
         b.full_name,
         b.avatar_url,
         b.headline,
         b.city_name,
         b.state_name,
         array(select t.title from public.scholar_titles t where t.scholar_id = b.id order by t.title),
         array(select l.name from public.scholar_languages sl
                join public.languages l on l.id = sl.language_id
               where sl.scholar_id = b.id order by l.name),
         b.years_experience,
         b.rating_avg,
         b.rating_count,
         b.verification_level,
         b.verified_at,
         b.teaches_online,
         b.teaches_offline,
         b.teaches_gender,
         b.salary_min_minor,
         b.salary_max_minor,
         b.salary_currency,
         b.salary_period,
         b.is_featured,
         b.distance_km,
         count(*) over () as total_count
    from base b
   order by
     -- ═══ RANKING EXPRESSION ═══════════════════════════════════════════════
     -- `maslak` and `fiqh_madhhab` are deliberately ABSENT from every line
     -- below. Noor takes no sectarian position, and this is asserted by
     -- supabase/tests/ranking_neutrality.sql, which parses the function body
     -- and fails the build if either column ever appears here (PRD TS-4).
     case when p_sort = 'relevance' then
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
     end desc nulls last,
     case when p_sort = 'rating'     then b.rating_avg       end desc nulls last,
     case when p_sort = 'experience' then b.years_experience end desc nulls last,
     case when p_sort = 'recent'     then b.published_at     end desc nulls last,
     case when p_sort = 'distance'   then b.distance_km      end asc  nulls last,
     b.id
   limit least(greatest(p_limit, 1), 48)
  offset greatest(p_offset, 0);
$$;

revoke execute on function public.search_scholars from public;
grant execute on function public.search_scholars to anon, authenticated;

comment on function public.search_scholars is
  'Single public read path for scholar data. Column list excludes phone/email by construction (PRD TS-1). Ranking excludes maslak/madhhab (PRD TS-4).';

-- ─── Single public profile ───────────────────────────────────────────────────
-- Same guarantee as the search RPC: no contact columns exist in the return type.
create or replace function public.scholar_public_profile(p_slug text)
returns table (
  id                 uuid,
  slug               text,
  full_name          text,
  avatar_url         text,
  headline           text,
  bio                text,
  gender             public.gender_t,
  city_name          text,
  state_name         text,
  country_name       text,
  years_experience   smallint,
  can_relocate       boolean,
  teaches_online     boolean,
  teaches_offline    boolean,
  teaches_gender     public.teaches_gender_t,
  maslak             text,
  fiqh_madhhab       text,
  salary_min_minor   bigint,
  salary_max_minor   bigint,
  salary_currency    char(3),
  salary_period      public.rate_period,
  video_intro_url    text,
  verification_level public.verification_level,
  verified_at        timestamptz,
  rating_avg         numeric,
  rating_count       int,
  completed_bookings int,
  response_rate      numeric,
  published_at       timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.slug, p.full_name, p.avatar_url, s.headline, s.bio, p.gender,
         c.name, st.name, co.name,
         s.years_experience, s.can_relocate, s.teaches_online, s.teaches_offline,
         s.teaches_gender, s.maslak, s.fiqh_madhhab,
         s.salary_min_minor, s.salary_max_minor, s.salary_currency, s.salary_period,
         s.video_intro_url, s.verification_level, s.verified_at,
         s.rating_avg, s.rating_count, s.completed_bookings, s.response_rate,
         s.published_at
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
grant execute on function public.scholar_public_profile to anon, authenticated;
