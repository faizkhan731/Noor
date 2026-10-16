-- ═════════════════════════════════════════════════════════════════════════════
-- 0003 · Scholars, credentials, verification, availability
-- Source of truth: docs/04-data-model.md §4–6
-- ═════════════════════════════════════════════════════════════════════════════

create table public.scholars (
  -- PK *and* FK: 1:1 with the identity record, cascading on delete.
  id               uuid primary key references public.profiles(id) on delete cascade,
  slug             text unique not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  headline         text check (length(headline) <= 140),
  bio              text check (length(bio) <= 4000),
  years_experience smallint check (years_experience between 0 and 80),

  city_id    int references public.cities(id) on delete set null,
  state_id   int references public.states(id) on delete set null,
  country_id int references public.countries(id) on delete set null,
  location   extensions.geography(Point, 4326),

  can_relocate     boolean not null default false,
  teaches_online   boolean not null default false,
  teaches_offline  boolean not null default true,
  travel_radius_km smallint check (travel_radius_km between 0 and 2000),

  -- A genuine access requirement for this audience, not an edge case. Stated by
  -- the scholar, never inferred from their own gender (PRD TS-3).
  teaches_gender public.teaches_gender_t not null default 'both',

  -- Self-declared, optional, filterable — and deliberately absent from every
  -- ranking expression (PRD TS-4, asserted by supabase/tests/ranking_neutrality).
  maslak       text,
  fiqh_madhhab text check (
    fiqh_madhhab is null or
    fiqh_madhhab in ('hanafi', 'shafii', 'maliki', 'hanbali', 'jafari', 'zaidi', 'other')
  ),

  -- Money: bigint minor units + ISO code. Never a float (docs/04 §0.6).
  salary_min_minor bigint check (salary_min_minor >= 0),
  salary_max_minor bigint,
  salary_currency  char(3) not null default 'INR',
  salary_period    public.rate_period not null default 'month',
  constraint salary_range_ordered check (
    salary_min_minor is null or salary_max_minor is null
    or salary_max_minor >= salary_min_minor
  ),

  video_intro_url    text,
  status             public.listing_status not null default 'draft',
  verification_level public.verification_level not null default 'unverified',
  verified_at        timestamptz,

  -- Trigger-maintained aggregates (0007). Sorting a search must never join
  -- reviews; correctness is guarded by a nightly reconciliation, not by hope.
  rating_avg         numeric(3,2) not null default 0 check (rating_avg between 0 and 5),
  rating_count       int not null default 0,
  completed_bookings int not null default 0,
  response_rate      numeric(4,3) check (response_rate between 0 and 1),
  completion_score   smallint not null default 0 check (completion_score between 0 and 100),

  is_featured    boolean not null default false,
  featured_until timestamptz,
  last_active_at timestamptz,
  published_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  search_vector tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(headline, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(bio, '')), 'C')
  ) stored
);

create trigger scholars_touch
  before update on public.scholars
  for each row execute function public.touch_updated_at();

create index scholars_search_gix   on public.scholars using gin (search_vector);
create index scholars_location_gix on public.scholars using gist (location);
-- Partial indexes: only listed scholars are ever browsed, so the index stays
-- small even as draft and unlisted rows accumulate.
create index scholars_browse_ix on public.scholars (verification_level desc, rating_avg desc)
  where status = 'listed';
create index scholars_city_ix  on public.scholars (city_id)  where status = 'listed';
create index scholars_state_ix on public.scholars (state_id) where status = 'listed';
create index scholars_featured_ix on public.scholars (is_featured)
  where status = 'listed' and is_featured;

create table public.scholar_titles (
  scholar_id uuid not null references public.scholars(id) on delete cascade,
  title      public.scholar_title not null,
  primary key (scholar_id, title)
);
create index scholar_titles_title_ix on public.scholar_titles (title);

create table public.scholar_languages (
  scholar_id  uuid not null references public.scholars(id) on delete cascade,
  language_id int not null references public.languages(id) on delete cascade,
  level       public.proficiency not null default 'fluent',
  primary key (scholar_id, language_id)
);
create index scholar_languages_lang_ix on public.scholar_languages (language_id);

create table public.scholar_services (
  id             uuid primary key default gen_random_uuid(),
  scholar_id     uuid not null references public.scholars(id) on delete cascade,
  service_id     int not null references public.services(id) on delete cascade,
  mode           public.teaching_mode not null default 'both',
  rate_min_minor bigint check (rate_min_minor >= 0),
  rate_max_minor bigint,
  rate_currency  char(3) not null default 'INR',
  rate_period    public.rate_period not null default 'hour',
  teaches_gender public.teaches_gender_t not null default 'both',
  notes          text check (length(notes) <= 500),
  is_active      boolean not null default true,
  unique (scholar_id, service_id),
  constraint service_rate_ordered check (
    rate_min_minor is null or rate_max_minor is null or rate_max_minor >= rate_min_minor
  )
);
create index scholar_services_service_ix on public.scholar_services (service_id) where is_active;

create table public.scholar_institutions (
  id               uuid primary key default gen_random_uuid(),
  scholar_id       uuid not null references public.scholars(id) on delete cascade,
  institution_id   int references public.institutions(id) on delete set null,
  -- Free text when the institution is not yet in the registry. A scholar from a
  -- small unlisted madrasa is exactly who this product is for, so an unknown
  -- institution must never block a profile.
  institution_name text not null,
  kind             text,   -- hifz | alimiyat | ifta | qirat | degree
  credential       text,
  from_year        smallint check (from_year between 1900 and 2200),
  to_year          smallint check (to_year between 1900 and 2200),
  constraint institution_years_ordered check (
    to_year is null or from_year is null or to_year >= from_year
  )
);
create index scholar_institutions_scholar_ix on public.scholar_institutions (scholar_id);

create table public.scholar_specializations (
  scholar_id uuid not null references public.scholars(id) on delete cascade,
  tag        text not null,
  primary key (scholar_id, tag)
);

-- ─── Verification (Sanad) ────────────────────────────────────────────────────
create table public.documents (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.profiles(id) on delete cascade,
  kind         public.document_type not null,
  -- PRIVATE bucket 'sanad-documents' (0009). Reachable only via a short-lived
  -- signed URL, never public, never CDN-cached (PRD TS-6).
  storage_path text not null,
  file_name    text,
  mime_type    text,
  size_bytes   int check (size_bytes > 0 and size_bytes <= 10485760),   -- 10 MB
  issued_by    text,
  issued_on    date,
  expires_on   date,
  is_primary   boolean not null default false,
  created_at   timestamptz not null default now()
);
create index documents_owner_ix on public.documents (owner_id);

create table public.verification_requests (
  id               uuid primary key default gen_random_uuid(),
  scholar_id       uuid not null references public.scholars(id) on delete cascade,
  requested_level  public.verification_level not null default 'document_verified',
  status           public.verification_status not null default 'pending',
  submitted_at     timestamptz not null default now(),
  reviewed_by      uuid references public.profiles(id) on delete set null,
  reviewed_at      timestamptz,
  decision_reason  text,
  reason_code      text check (
    reason_code is null or reason_code in (
      'illegible', 'name_mismatch', 'expired', 'unverifiable_institution', 'suspected_forgery'
    )
  ),
  -- Staff-only. Never surfaced to the scholar; RLS on this table is all-or-nothing
  -- so the column is only reachable by staff reads.
  reviewer_notes   text,

  -- The DB, not the action layer, is what stops a scholar flooding the queue.
  constraint one_open_request_per_scholar
    exclude using btree (scholar_id with =)
    where (status in ('pending', 'info_requested'))
);
create index verification_queue_ix on public.verification_requests (submitted_at)
  where status in ('pending', 'info_requested');

create table public.verification_request_documents (
  request_id  uuid not null references public.verification_requests(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  primary key (request_id, document_id)
);

-- ─── Availability ────────────────────────────────────────────────────────────
-- Rules, not materialised slots: 12 months of slots per scholar is millions of
-- dead rows. Resolution happens on read, for the requested window only.
create table public.availability_rules (
  id         uuid primary key default gen_random_uuid(),
  scholar_id uuid not null references public.scholars(id) on delete cascade,
  weekday    smallint not null check (weekday between 0 and 6),   -- 0 = Sunday
  starts_at  time not null,
  ends_at    time not null,
  timezone   text not null default 'Asia/Kolkata',
  mode       public.teaching_mode not null default 'both',
  is_active  boolean not null default true,
  constraint availability_window_ordered check (ends_at > starts_at)
);
create index availability_rules_scholar_ix on public.availability_rules (scholar_id) where is_active;

create table public.availability_exceptions (
  id             uuid primary key default gen_random_uuid(),
  scholar_id     uuid not null references public.scholars(id) on delete cascade,
  on_date        date not null,
  is_unavailable boolean not null default true,
  starts_at      time,
  ends_at        time,
  reason         text,
  unique (scholar_id, on_date, starts_at)
);
