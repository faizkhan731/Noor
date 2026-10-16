-- ═════════════════════════════════════════════════════════════════════════════
-- 0007 · Aggregate maintenance and derived values
-- Source of truth: docs/04-data-model.md §11
--
-- Denormalised counters exist so that sorting a search never joins reviews.
-- They are fast but must be auditable, which is what reconcile_aggregates() is
-- for — run nightly, alert on drift, never trust the trigger blindly.
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── Ratings ─────────────────────────────────────────────────────────────────
create or replace function public.refresh_scholar_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid := coalesce(new.scholar_id, old.scholar_id);
begin
  update public.scholars s
     set rating_avg = coalesce((
           select round(avg(r.rating)::numeric, 2)
             from public.reviews r
            where r.scholar_id = target and not r.is_hidden
         ), 0),
         rating_count = (
           select count(*)
             from public.reviews r
            where r.scholar_id = target and not r.is_hidden
         )
   where s.id = target;
  return null;
end;
$$;

create trigger reviews_refresh_rating
  after insert or update or delete on public.reviews
  for each row execute function public.refresh_scholar_rating();

-- ─── Completed bookings and response rate ────────────────────────────────────
create or replace function public.refresh_scholar_booking_stats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid := coalesce(new.scholar_id, old.scholar_id);
begin
  update public.scholars s
     set completed_bookings = (
           select count(*) from public.bookings b
            where b.scholar_id = target and b.status = 'completed'
         ),
         -- Share of enquiries that ever received a decision. Enquiries still
         -- inside their reply window are excluded, so a scholar is not
         -- penalised for a request that arrived an hour ago.
         response_rate = (
           select case when count(*) = 0 then null
                       else round(count(*) filter (where b.responded_at is not null)::numeric
                                  / count(*), 3)
                  end
             from public.bookings b
            where b.scholar_id = target
              and (b.responded_at is not null or b.created_at < now() - interval '48 hours')
         )
   where s.id = target;
  return null;
end;
$$;

create trigger bookings_refresh_stats
  after insert or update of status, responded_at or delete on public.bookings
  for each row execute function public.refresh_scholar_booking_stats();

-- ─── City counts ─────────────────────────────────────────────────────────────
create or replace function public.refresh_city_scholar_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Both sides, because a scholar moving city changes two rows.
  if tg_op in ('UPDATE', 'DELETE') and old.city_id is not null then
    update public.cities c
       set scholar_count = (
             select count(*) from public.scholars s
              where s.city_id = old.city_id and s.status = 'listed'
           )
     where c.id = old.city_id;
  end if;

  if tg_op in ('INSERT', 'UPDATE') and new.city_id is not null then
    update public.cities c
       set scholar_count = (
             select count(*) from public.scholars s
              where s.city_id = new.city_id and s.status = 'listed'
           )
     where c.id = new.city_id;
  end if;

  return null;
end;
$$;

create trigger scholars_refresh_city_count
  after insert or update of city_id, status or delete on public.scholars
  for each row execute function public.refresh_city_scholar_count();

-- ─── Profile completion ──────────────────────────────────────────────────────
-- Weighted and transparent (docs/10 §1). An opaque percentage is a dark
-- pattern; scholars are shown exactly what moves this number.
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
    + (case when exists (select 1 from public.availability_rules a
                          where a.scholar_id = s.id and a.is_active) then 10 else 0 end)
    + (case when exists (select 1 from public.documents d where d.owner_id = s.id) then 10 else 0 end)
    + (case when s.video_intro_url is not null then 5 else 0 end)
  ))::smallint
  from public.scholars s
  join public.profiles p on p.id = s.id
 where s.id = p_scholar_id;
$$;

-- ─── Nightly reconciliation ──────────────────────────────────────────────────
-- Recomputes every trigger-maintained counter from source and returns the rows
-- that had drifted. Called by /api/cron/reconcile-aggregates; a non-empty result
-- is an alert, not a log line.
create or replace function public.reconcile_aggregates()
returns table (scholar_id uuid, field text, was numeric, now_is numeric)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with truth as (
    select s.id,
           s.rating_avg, s.rating_count, s.completed_bookings,
           coalesce((select round(avg(r.rating)::numeric, 2) from public.reviews r
                      where r.scholar_id = s.id and not r.is_hidden), 0) as real_avg,
           (select count(*) from public.reviews r
             where r.scholar_id = s.id and not r.is_hidden) as real_count,
           (select count(*) from public.bookings b
             where b.scholar_id = s.id and b.status = 'completed') as real_completed
      from public.scholars s
  ), drift as (
    select t.id, 'rating_avg' as field, t.rating_avg::numeric as was, t.real_avg as now_is
      from truth t where t.rating_avg is distinct from t.real_avg
    union all
    select t.id, 'rating_count', t.rating_count::numeric, t.real_count::numeric
      from truth t where t.rating_count is distinct from t.real_count
    union all
    select t.id, 'completed_bookings', t.completed_bookings::numeric, t.real_completed::numeric
      from truth t where t.completed_bookings is distinct from t.real_completed
  )
  select d.id, d.field, d.was, d.now_is from drift d;

  update public.scholars s
     set rating_avg = coalesce((select round(avg(r.rating)::numeric, 2) from public.reviews r
                                 where r.scholar_id = s.id and not r.is_hidden), 0),
         rating_count = (select count(*) from public.reviews r
                          where r.scholar_id = s.id and not r.is_hidden),
         completed_bookings = (select count(*) from public.bookings b
                                where b.scholar_id = s.id and b.status = 'completed');
end;
$$;

revoke execute on function public.reconcile_aggregates() from public, anon, authenticated;
