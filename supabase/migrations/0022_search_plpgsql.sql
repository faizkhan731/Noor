-- ═════════════════════════════════════════════════════════════════════════════
-- 0022 · search_scholars becomes PL/pgSQL, for the plan cache
--
-- 0021 fixed a real inefficiency and moved the number not at all: the browse
-- page still took 12.4 s at 20 000 scholars. The cause was never the query
-- shape. It was **which plan the query got**.
--
-- Measured on the identical body, same data, same session:
--
--     custom plan  (arguments visible to the planner)      30 ms
--     generic plan (arguments as placeholders)          13 686 ms
--
-- A `language sql` function that cannot be inlined — and `security definer`
-- functions never are — is planned once with its arguments as placeholders. This
-- function has roughly twenty predicates shaped `($n is null or col = $n)`. The
-- planner cannot know they are all null, so it multiplies their selectivities and
-- estimates **1 row** where 20 008 survive. On an estimate of 1 it picks nested
-- loops, and then:
--
--     Seq Scan on profiles  (actual rows=10004 loops=20008)
--     Seq Scan on cities    (actual rows=16    loops=20008)
--     Seq Scan on states    (actual rows=6     loops=20008)
--
-- Three full table scans per candidate scholar. That is the 13.1 million buffer
-- reads, and it is a misestimate, not a missing index — no index would have
-- helped, which is why the first attempt at this did nothing.
--
-- PL/pgSQL's plan cache behaves differently: it builds a custom plan for the
-- first executions and keeps using custom plans while they cost less than the
-- generic one. Here the generic plan costs 2.9 million and the custom plan ten
-- thousand, so it will never switch. The body below is byte-for-byte the 0021
-- body, wrapped in `return query`.
--
-- The alternative was dynamic SQL, assembling only the predicates a given request
-- needs. It plans even better and it puts string concatenation in the one read
-- path that every public search goes through — the wrong place to introduce an
-- injection surface for a gain we do not need.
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
grant execute on function public.search_scholars to anon, authenticated;

comment on function public.search_scholars is
  'Single public read path for scholar data. Column list excludes phone/email by construction (PRD TS-1). Ranking excludes maslak/madhhab (PRD TS-4). Pages before expanding per-row arrays (0021). PL/pgSQL so the planner sees real arguments (0022).';
