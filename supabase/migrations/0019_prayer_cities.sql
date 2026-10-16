-- ═════════════════════════════════════════════════════════════════════════════
-- 0019 · City coordinates for prayer times
--
-- The prayer widget needs latitude and longitude client-side. `cities.location`
-- is a PostGIS geography, which PostgREST returns as an opaque encoded string,
-- so a plain select cannot give the calculation what it needs.
--
-- This matters more than most plumbing: a widget that falls back to 0,0 computes
-- times for the Gulf of Guinea and presents them as local prayer times. Wrong
-- coordinates here are not a cosmetic bug.
-- ═════════════════════════════════════════════════════════════════════════════

create or replace function public.prayer_cities(p_limit int default 60)
returns table (
  id         int,
  name       text,
  state_name text,
  lat        double precision,
  lng        double precision
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id,
         c.name,
         s.name,
         extensions.st_y(c.location::extensions.geometry),
         extensions.st_x(c.location::extensions.geometry)
    from public.cities c
    join public.states s on s.id = c.state_id
   where c.is_active
     -- Only cities we actually hold a position for. A city without coordinates
     -- must not appear in the picker at all.
     and c.location is not null
   order by c.scholar_count desc, c.population desc nulls last
   limit least(greatest(p_limit, 1), 200);
$$;

revoke execute on function public.prayer_cities(int) from public;
grant execute on function public.prayer_cities(int) to anon, authenticated, service_role;
