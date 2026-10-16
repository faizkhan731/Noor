-- ─────────────────────────────────────────────────────────────────────────────
-- Marital status on a scholar's profile.
--
-- Requested for the scholar onboarding form and the public profile. It sits
-- beside `gender`, which is already collected and already published, and it is
-- disclosed for the same reason: families choosing someone to teach their
-- children — and women choosing a teacher in particular — routinely want to know,
-- and in this community not answering is itself an answer. Publishing it is the
-- product decision; what this migration does is make it *optional* and make the
-- optionality real.
--
-- Nullable with no default, deliberately. A NOT NULL column with a 'single'
-- default would silently assert something false about every existing scholar and
-- about anyone who declines to say. `null` means "not stated" and the UI renders
-- nothing rather than guessing.
--
-- On `profiles` rather than `scholars`, because it describes the person and not
-- the listing — the same place `gender` and `date_of_birth` already live. That
-- also means it inherits `profiles_select_self`, so it is readable only by the
-- owner and staff; the public path is `scholar_public_profile()` below, whose
-- return type is the thing that decides what a visitor can see.
-- ─────────────────────────────────────────────────────────────────────────────

create type public.marital_status_t as enum ('single', 'married', 'divorced', 'widowed');

comment on type public.marital_status_t is
  'Self-declared. Never verified, never used in ranking, and never required.';

alter table public.profiles
  add column marital_status public.marital_status_t;

comment on column public.profiles.marital_status is
  'Optional and self-declared. NULL means not stated, which the UI renders as '
  'nothing at all — not as "single". Published on listed scholar profiles via '
  'scholar_public_profile(); invisible for everyone else, since profiles is '
  'self-read only.';

-- ─── Publish it on the profile ───────────────────────────────────────────────
-- The return type has to change, so this is a drop and recreate rather than a
-- `create or replace`. Body is otherwise unchanged from migration 0006.
drop function if exists public.scholar_public_profile(text);

create function public.scholar_public_profile(p_slug text)
returns table (
  id uuid,
  slug text,
  full_name text,
  avatar_url text,
  headline text,
  bio text,
  gender public.gender_t,
  marital_status public.marital_status_t,
  city_name text,
  state_name text,
  country_name text,
  years_experience smallint,
  can_relocate boolean,
  teaches_online boolean,
  teaches_offline boolean,
  teaches_gender public.teaches_gender_t,
  maslak text,
  fiqh_madhhab text,
  salary_min_minor bigint,
  salary_max_minor bigint,
  salary_currency character,
  salary_period public.rate_period,
  video_intro_url text,
  verification_level public.verification_level,
  verified_at timestamptz,
  rating_avg numeric,
  rating_count integer,
  completed_bookings integer,
  response_rate numeric,
  published_at timestamptz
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

-- Same grants the dropped function carried. A drop takes its privileges with it,
-- and a public read path that nobody may execute fails at first use rather than
-- at deploy — so these are not optional tidying.
revoke execute on function public.scholar_public_profile(text) from public;
grant execute on function public.scholar_public_profile(text) to anon, authenticated, service_role;

comment on function public.scholar_public_profile(text) is
  'Public read path for a listed scholar. The return type cannot express phone '
  'or email, which is the point — see AGENTS.md. Marital status is included '
  'because it is published on the profile; it is NULL when not stated.';
