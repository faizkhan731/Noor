-- ═════════════════════════════════════════════════════════════════════════════
-- Seed — local development and staging only.
--
-- Reference data (countries → cities, languages, services, institutions) is
-- real and is intended to ship to production.
--
-- The demo scholars at the bottom are NOT. They are composites with fictional
-- names, no photographs, and example.test email addresses. Fabricating
-- photorealistic identities for religious figures would be dishonest, and a
-- seed that looks like production data is a trap for whoever deploys next.
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── Countries ───────────────────────────────────────────────────────────────
insert into public.countries (iso2, name, slug, phone_code, currency, is_active) values
  ('IN', 'India',                'india',        '+91',  'INR', true),
  ('AE', 'United Arab Emirates', 'uae',          '+971', 'AED', false),
  ('SA', 'Saudi Arabia',         'saudi-arabia', '+966', 'SAR', false),
  ('GB', 'United Kingdom',       'united-kingdom','+44', 'GBP', false),
  ('US', 'United States',        'united-states','+1',   'USD', false)
on conflict (iso2) do nothing;

-- ─── States (India) ──────────────────────────────────────────────────────────
insert into public.states (country_id, name, slug)
select c.id, v.name, v.slug
  from public.countries c,
       (values
         ('Uttar Pradesh',   'uttar-pradesh'),
         ('Maharashtra',     'maharashtra'),
         ('Telangana',       'telangana'),
         ('Delhi',           'delhi'),
         ('West Bengal',     'west-bengal'),
         ('Bihar',           'bihar'),
         ('Madhya Pradesh',  'madhya-pradesh'),
         ('Karnataka',       'karnataka'),
         ('Gujarat',         'gujarat'),
         ('Rajasthan',       'rajasthan'),
         ('Kerala',          'kerala'),
         ('Tamil Nadu',      'tamil-nadu'),
         ('Andhra Pradesh',  'andhra-pradesh'),
         ('Jharkhand',       'jharkhand'),
         ('Assam',           'assam'),
         ('Jammu and Kashmir','jammu-and-kashmir')
       ) as v(name, slug)
 where c.iso2 = 'IN'
on conflict (country_id, slug) do nothing;

-- ─── Cities ──────────────────────────────────────────────────────────────────
-- Coordinates are real; they drive radius search via PostGIS.
insert into public.cities (state_id, country_id, name, slug, location, population)
select s.id, s.country_id, v.name, v.slug,
       extensions.st_setsrid(extensions.st_makepoint(v.lng, v.lat), 4326)::extensions.geography,
       v.population
  from public.states s
  join (values
    ('uttar-pradesh',    'Lucknow',    'lucknow',     80.9462, 26.8467, 2817105),
    ('uttar-pradesh',    'Kanpur',     'kanpur',      80.3319, 26.4499, 2765348),
    ('uttar-pradesh',    'Varanasi',   'varanasi',    82.9739, 25.3176, 1198491),
    ('uttar-pradesh',    'Aligarh',    'aligarh',     78.0880, 27.8974,  874408),
    ('uttar-pradesh',    'Azamgarh',   'azamgarh',    83.1859, 26.0685,  116705),
    ('uttar-pradesh',    'Saharanpur', 'saharanpur',  77.5460, 29.9640,  705478),
    ('uttar-pradesh',    'Deoband',    'deoband',     77.6800, 29.6940,   97037),
    ('maharashtra',      'Mumbai',     'mumbai',      72.8777, 19.0760,12442373),
    ('maharashtra',      'Pune',       'pune',        73.8567, 18.5204, 3124458),
    ('maharashtra',      'Aurangabad', 'aurangabad',  75.3433, 19.8762, 1175116),
    ('telangana',        'Hyderabad',  'hyderabad',   78.4867, 17.3850, 6809970),
    ('telangana',        'Warangal',   'warangal',    79.5941, 17.9689,  811844),
    ('delhi',            'Delhi',      'delhi',       77.1025, 28.7041,16787941),
    ('west-bengal',      'Kolkata',    'kolkata',     88.3639, 22.5726, 4496694),
    ('west-bengal',      'Murshidabad','murshidabad', 88.2700, 24.1750,   44019),
    ('bihar',            'Patna',      'patna',       85.1376, 25.5941, 1684222),
    ('bihar',            'Darbhanga',  'darbhanga',   85.8918, 26.1542,  294116),
    ('madhya-pradesh',   'Bhopal',     'bhopal',      77.4126, 23.2599, 1798218),
    ('madhya-pradesh',   'Indore',     'indore',      75.8577, 22.7196, 1994397),
    ('karnataka',        'Bengaluru',  'bengaluru',   77.5946, 12.9716, 8443675),
    ('karnataka',        'Bhatkal',    'bhatkal',     74.5550, 13.9850,   32277),
    ('gujarat',          'Ahmedabad',  'ahmedabad',   72.5714, 23.0225, 5570585),
    ('gujarat',          'Surat',      'surat',       72.8311, 21.1702, 4467797),
    ('rajasthan',        'Jaipur',     'jaipur',      75.7873, 26.9124, 3046163),
    ('kerala',           'Malappuram', 'malappuram',  76.0740, 11.0510,  101386),
    ('kerala',           'Kozhikode',  'kozhikode',   75.7804, 11.2588,  609224),
    ('tamil-nadu',       'Chennai',    'chennai',     80.2707, 13.0827, 4646732),
    ('andhra-pradesh',   'Kurnool',    'kurnool',     78.0373, 15.8281,  424920),
    ('jharkhand',        'Ranchi',     'ranchi',      85.3096, 23.3441, 1073440),
    ('assam',            'Guwahati',   'guwahati',    91.7362, 26.1445,  963429),
    ('jammu-and-kashmir','Srinagar',   'srinagar',    74.7973, 34.0837, 1180570)
  ) as v(state_slug, name, slug, lng, lat, population)
    on v.state_slug = s.slug
on conflict (state_id, slug) do nothing;

-- ─── Languages ───────────────────────────────────────────────────────────────
insert into public.languages (code, name, native_name, direction) values
  ('ur', 'Urdu',      'اردو',      'rtl'),
  ('ar', 'Arabic',    'العربية',   'rtl'),
  ('hi', 'Hindi',     'हिन्दी',      'ltr'),
  ('en', 'English',   'English',   'ltr'),
  ('bn', 'Bengali',   'বাংলা',      'ltr'),
  ('gu', 'Gujarati',  'ગુજરાતી',    'ltr'),
  ('mr', 'Marathi',   'मराठी',      'ltr'),
  ('ta', 'Tamil',     'தமிழ்',      'ltr'),
  ('te', 'Telugu',    'తెలుగు',     'ltr'),
  ('ml', 'Malayalam', 'മലയാളം',    'ltr'),
  ('kn', 'Kannada',   'ಕನ್ನಡ',      'ltr'),
  ('fa', 'Persian',   'فارسی',     'rtl'),
  ('ps', 'Pashto',    'پښتو',      'rtl'),
  ('ks', 'Kashmiri',  'کٲشُر',     'rtl')
on conflict (code) do nothing;

-- ─── Services ────────────────────────────────────────────────────────────────
-- `involves_minors` gates listing on document verification (PRD TS-2).
insert into public.services (slug, name, description, category, involves_minors, default_mode, sort_order) values
  ('imamat',          'Imamat',              'Leading the five daily prayers for a masjid.',                  'masjid',    false, 'offline',  1),
  ('tarawih',         'Tarawih',             'Leading Tarawih prayers during Ramadan.',                       'masjid',    false, 'offline',  2),
  ('khutbah',         'Khutbah',             'Delivering the Friday sermon.',                                 'masjid',    false, 'offline',  3),
  ('nikah',           'Nikah',               'Officiating a marriage contract.',                              'occasion',  false, 'offline',  4),
  ('quran-teaching',  'Qur’an teaching',     'Teaching recitation and memorisation of the Qur’an.',           'teaching',  true,  'both',     5),
  ('tajweed',         'Tajwid',              'Rules of recitation and pronunciation.',                        'teaching',  true,  'both',     6),
  ('hifz-revision',   'Hifz revision',       'Structured revision for those who have memorised the Qur’an.',  'teaching',  true,  'both',     7),
  ('arabic-teaching', 'Arabic teaching',     'Classical and conversational Arabic.',                          'teaching',  true,  'both',     8),
  ('islamic-studies', 'Islamic studies',     'Fiqh, seerah, aqidah and hadith for general students.',         'teaching',  true,  'both',     9),
  ('counselling',     'Islamic counselling', 'Guidance on family, marriage and personal matters.',            'guidance',  false, 'both',    10),
  ('home-tuition',    'Home tuition',        'Teaching in the student’s own home.',                           'teaching',  true,  'offline', 11),
  ('online-classes',  'Online classes',      'Scheduled classes delivered remotely.',                         'teaching',  true,  'online',  12)
on conflict (slug) do nothing;

-- ─── Institutions ────────────────────────────────────────────────────────────
insert into public.institutions (name, slug, kind, is_verified, city_id)
select v.name, v.slug, v.kind, v.is_verified, c.id
  from (values
    ('Darul Uloom Deoband',            'darul-uloom-deoband',       'darul_uloom', true,  'deoband'),
    ('Nadwatul Ulama',                 'nadwatul-ulama',            'jamia',       true,  'lucknow'),
    ('Mazahir Uloom',                  'mazahir-uloom',             'madrasa',     true,  'saharanpur'),
    ('Jamia Nizamia',                  'jamia-nizamia',             'jamia',       true,  'hyderabad'),
    ('Al Jamiatul Ashrafia',           'al-jamiatul-ashrafia',      'jamia',       true,  'azamgarh'),
    ('Aligarh Muslim University',      'aligarh-muslim-university', 'university',  true,  'aligarh'),
    ('Jamia Millia Islamia',           'jamia-millia-islamia',      'university',  true,  'delhi'),
    ('Darul Uloom Nadwatul Ulama',     'darul-uloom-nadwatul-ulama','darul_uloom', true,  'lucknow'),
    ('Jamia Darul Huda',               'jamia-darul-huda',          'jamia',       true,  'malappuram'),
    ('Anjuman Hami E Muslimeen',       'anjuman-hami-e-muslimeen',  'madrasa',     false, 'bhatkal')
  ) as v(name, slug, kind, is_verified, city_slug)
  left join public.cities c on c.slug = v.city_slug
on conflict (slug) do nothing;

-- ═════════════════════════════════════════════════════════════════════════════
-- DEMO SCHOLARS — local/staging only. Fictional composites.
-- ═════════════════════════════════════════════════════════════════════════════

-- auth.users insert fires handle_new_user(), which creates profiles + a seeker
-- role. We then upgrade the role and attach the scholar record.
-- The empty-string token columns are not optional. GoTrue scans them into Go
-- `string`, so a NULL makes every sign-in fail with
-- "converting NULL to string is unsupported" — the account exists but can never
-- log in. Postgres defaults them to NULL, so they must be set explicitly.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
)
select '00000000-0000-0000-0000-000000000000',
       v.id, 'authenticated', 'authenticated', v.email,
       extensions.crypt('noor-demo-password', extensions.gen_salt('bf')),
       now(),
       '{"provider":"email","providers":["email"]}'::jsonb,
       jsonb_build_object('full_name', v.full_name, 'email_verified', true),
       now() - (v.age_days || ' days')::interval,
       now(),
       '', '', '', '', '', '', '', ''
  from (values
    ('11111111-1111-4111-8111-111111111101'::uuid, 'bilal@example.test',   'Hafiz Bilal Ahmed',      420),
    ('11111111-1111-4111-8111-111111111102'::uuid, 'nasreen@example.test', 'Ustadha Nasreen Fatima', 300),
    ('11111111-1111-4111-8111-111111111103'::uuid, 'zaid@example.test',    'Mufti Zaid Rahmani',     640),
    ('11111111-1111-4111-8111-111111111104'::uuid, 'imran@example.test',   'Qari Imran Siddiqui',    510),
    ('11111111-1111-4111-8111-111111111105'::uuid, 'qadir@example.test',   'Maulana Abdul Qadir',    720),
    ('11111111-1111-4111-8111-111111111106'::uuid, 'suhail@example.test',  'Hafiz Suhail Akhtar',    150),
    ('11111111-1111-4111-8111-111111111107'::uuid, 'ayesha@example.test',  'Ustadha Ayesha Khan',    200),
    ('11111111-1111-4111-8111-111111111108'::uuid, 'rashid@example.test',  'Hafiz Rashid Alam',       90),

    -- ── Staff and a pure seeker ────────────────────────────────────────────
    -- Until these existed the admin console built in M5 was unreachable on a
    -- fresh clone: every seeded account was a scholar, and nothing granted
    -- `admin` or `moderator`, so `/admin` answered 403 to all of them. Two
    -- admins rather than one, because the pre-launch checklist requires it —
    -- a single admin is a single point of lockout.
    ('22222222-2222-4222-8222-222222222201'::uuid, 'admin@example.test',     'Aisha Rahman (admin)',   500),
    ('22222222-2222-4222-8222-222222222202'::uuid, 'admin2@example.test',    'Yusuf Patel (admin)',    500),
    ('22222222-2222-4222-8222-222222222203'::uuid, 'moderator@example.test', 'Sana Iqbal (moderator)', 400),
    -- Every other seeded account holds the `scholar` role, which made it
    -- impossible to exercise a seeker-only journey without first revoking one.
    ('33333333-3333-4333-8333-333333333301'::uuid, 'seeker@example.test',    'Fatima Sheikh',          120)
  ) as v(id, email, full_name, age_days)
on conflict (id) do nothing;

-- Every user needs a matching identity row, or the account has no linked
-- provider and several auth flows (identity listing, account linking) break.
insert into auth.identities (
  provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
)
select u.id::text, u.id,
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
  from auth.users u
 where u.email like '%@example.test'
on conflict (provider, provider_id) do nothing;

-- Contact details on the two parties the E2E suite drives.
-- Without a phone here, `tests/e2e/03-enquiry-lifecycle.spec.ts` cannot tell a
-- working contact gate from an empty column: the assertion that no phone number
-- appears before acceptance would pass for the wrong reason. PRD TS-1 is the
-- product's central promise, so its test must be able to fail.
update public.profiles
   set phone = case id
                 when '33333333-3333-4333-8333-333333333301'::uuid then '+91 98200 11223'
                 when '11111111-1111-4111-8111-111111111101'::uuid then '+91 98200 44556'
               end
 where id in ('33333333-3333-4333-8333-333333333301'::uuid,
              '11111111-1111-4111-8111-111111111101'::uuid);

-- Marital status on a few scholars, and deliberately not on the rest.
-- Optional fields are where "not stated" bugs hide: if every fixture had a value
-- the UI would never be exercised on NULL, and rendering NULL as "Single" would
-- go unnoticed. Two stated, the rest left blank on purpose.
update public.profiles
   set marital_status = case id
         when '11111111-1111-4111-8111-111111111101'::uuid then 'married'
         when '11111111-1111-4111-8111-111111111102'::uuid then 'single'
         when '11111111-1111-4111-8111-111111111107'::uuid then 'widowed'
       end::public.marital_status_t
 where id in ('11111111-1111-4111-8111-111111111101'::uuid,
              '11111111-1111-4111-8111-111111111102'::uuid,
              '11111111-1111-4111-8111-111111111107'::uuid);

update public.profiles p
   set gender   = v.gender::public.gender_t,
       timezone = 'Asia/Kolkata'
  from (values
    ('11111111-1111-4111-8111-111111111101'::uuid, 'male'),
    ('11111111-1111-4111-8111-111111111102'::uuid, 'female'),
    ('11111111-1111-4111-8111-111111111103'::uuid, 'male'),
    ('11111111-1111-4111-8111-111111111104'::uuid, 'male'),
    ('11111111-1111-4111-8111-111111111105'::uuid, 'male'),
    ('11111111-1111-4111-8111-111111111106'::uuid, 'male'),
    ('11111111-1111-4111-8111-111111111107'::uuid, 'female'),
    ('11111111-1111-4111-8111-111111111108'::uuid, 'male')
  ) as v(id, gender)
 where p.id = v.id;

insert into public.user_roles (user_id, role)
select id, 'scholar'::public.app_role
  from public.profiles
 where id::text like '11111111-1111-4111-8111-1111111111%'
on conflict do nothing;

-- Onboarding state that matches the fixtures. The scholars have finished
-- profiles (most are listed and verified) and the seeker sends real enquiries,
-- yet all of them were left with a null `onboarded_at` — so every one was told
-- "Finish setting up" and offered the role chooser for a flow they had, by the
-- fixtures' own account, completed. Staff are left null on purpose: that is
-- their real state in production, and the header and `resolveDestination` must
-- keep routing them past onboarding (see `accountLink`).
update public.profiles
   set onboarded_at = now()
 where id::text like '11111111-1111-4111-8111-1111111111%'
    or id = '33333333-3333-4333-8333-333333333301'::uuid;

-- Staff roles. `handle_new_user` already granted each of them `seeker`;
-- `readRoleClaim` resolves to the highest role held, so these are additive.
insert into public.user_roles (user_id, role)
values
  ('22222222-2222-4222-8222-222222222201'::uuid, 'admin'),
  ('22222222-2222-4222-8222-222222222202'::uuid, 'admin'),
  ('22222222-2222-4222-8222-222222222203'::uuid, 'moderator')
on conflict do nothing;

insert into public.scholars (
  id, slug, headline, bio, years_experience,
  city_id, state_id, country_id, location,
  can_relocate, teaches_online, teaches_offline, teaches_gender,
  maslak, fiqh_madhhab,
  salary_min_minor, salary_max_minor, salary_currency, salary_period,
  status, verification_level, verified_at, is_featured, last_active_at, published_at
)
select v.id, v.slug, v.headline, v.bio, v.years,
       c.id, c.state_id, c.country_id, c.location,
       v.relocate, v.online, v.offline, v.teaches::public.teaches_gender_t,
       v.maslak, v.madhhab,
       v.smin, v.smax, 'INR', v.period::public.rate_period,
       'listed', v.level::public.verification_level,
       now() - (v.verified_days_ago || ' days')::interval,
       v.featured,
       now() - (v.active_days_ago || ' days')::interval,
       now() - (v.published_days_ago || ' days')::interval
  from (values
    ('11111111-1111-4111-8111-111111111101'::uuid, 'hafiz-bilal-ahmed', 'lucknow',
     'Hifz revision and Tarawih imamat, eight years across Uttar Pradesh',
     'I completed my hifz at Nadwatul Ulama in 2016 and have led Tarawih every Ramadan since. Most of my week is spent on revision with students who have finished their memorisation and want to hold on to it. I teach patiently and I do not rush a student who is struggling.',
     8, false, true, true, 'both', 'deobandi', 'hanafi', 1500000, 2000000, 'month',
     'document_verified', 136, true, 2, 400),
    ('11111111-1111-4111-8111-111111111102'::uuid, 'ustadha-nasreen-fatima', 'hyderabad',
     'Qur’an and tajwid for girls, online — patient with beginners',
     'I teach girls and women only, entirely online, which suits families who prefer their daughters study at home. I start from the letters if that is where a student is, and I do not make anyone feel behind. Evenings and weekends.',
     6, false, true, false, 'female', null, 'hanafi', 60000, 90000, 'hour',
     'document_verified', 179, true, 1, 290),
    ('11111111-1111-4111-8111-111111111103'::uuid, 'mufti-zaid-rahmani', 'delhi',
     'Nikah, inheritance guidance and family counselling',
     'Fourteen years in ifta. I officiate nikah across Delhi NCR and advise families on inheritance and marital matters. I give my time to counselling before anyone reaches the point of separation, and I do not charge for that.',
     14, true, true, true, 'both', 'barelvi', 'hanafi', 500000, null, 'event',
     'institution_endorsed', 265, true, 4, 620),
    ('11111111-1111-4111-8111-111111111104'::uuid, 'qari-imran-siddiqui', 'mumbai',
     'Qira’at in the seven readings; Tarawih every Ramadan since 2014',
     'Trained in the seven qira’at. I lead Tarawih in Mumbai and teach recitation to students who already read fluently and want to refine their tajwid and maqamat.',
     11, true, false, true, 'male', 'deobandi', 'hanafi', 2500000, 3500000, 'month',
     'document_verified', 158, true, 6, 480),
    ('11111111-1111-4111-8111-111111111105'::uuid, 'maulana-abdul-qadir', 'bhopal',
     'Arabic grammar and Islamic studies for older students',
     'Nineteen years teaching nahw, sarf and the classical texts. I work best with adults and older students who want to read the sources themselves rather than in translation. Online or at my madrasa.',
     19, false, true, true, 'both', null, 'hanafi', 80000, 120000, 'hour',
     'document_verified', 231, true, 3, 700),
    ('11111111-1111-4111-8111-111111111106'::uuid, 'hafiz-suhail-akhtar', 'kolkata',
     'Home tuition for children’s hifz, Kolkata and Howrah',
     'I teach children in their own homes across Kolkata and Howrah. Parents sit in on the first few lessons and are welcome any time after. I take a small number of students so each one gets proper attention.',
     5, false, false, true, 'male', null, 'hanafi', 700000, 1000000, 'month',
     'document_verified', 115, true, 1, 140),
    ('11111111-1111-4111-8111-111111111107'::uuid, 'ustadha-ayesha-khan', 'lucknow',
     'Islamic studies and Arabic for women, in person and online',
     'I teach women and girls in Lucknow, in person and online. Seerah, fiqh of worship, and Arabic for those who want to read the Qur’an with understanding.',
     7, false, true, true, 'female', null, 'hanafi', 70000, 100000, 'hour',
     'document_verified', 96, false, 5, 190),
    ('11111111-1111-4111-8111-111111111108'::uuid, 'hafiz-rashid-alam', 'patna',
     'Recently completed hifz; teaching children online and in Patna',
     'I finished my hifz last year and I am building my teaching experience. I charge less than more established teachers because of that, and I would rather be honest about it than overstate what I have done.',
     1, true, true, true, 'male', null, 'hanafi', 40000, 60000, 'hour',
     'email_verified', 0, false, 0, 80)
  ) as v(id, slug, city_slug, headline, bio, years, relocate, online, offline, teaches,
         maslak, madhhab, smin, smax, period, level, verified_days_ago, featured,
         active_days_ago, published_days_ago)
  join public.cities c on c.slug = v.city_slug
on conflict (id) do nothing;

-- The unverified scholar has no verified_at date; a badge must never imply a
-- check that did not happen (PRD TS-8).
update public.scholars set verified_at = null where verification_level = 'email_verified';

insert into public.scholar_titles (scholar_id, title)
select v.id::uuid, v.title::public.scholar_title
  from (values
    ('11111111-1111-4111-8111-111111111101', 'hafiz'), ('11111111-1111-4111-8111-111111111101', 'qari'),
    ('11111111-1111-4111-8111-111111111101', 'imam'),
    ('11111111-1111-4111-8111-111111111102', 'hafiz'), ('11111111-1111-4111-8111-111111111102', 'teacher'),
    ('11111111-1111-4111-8111-111111111103', 'mufti'), ('11111111-1111-4111-8111-111111111103', 'alim'),
    ('11111111-1111-4111-8111-111111111103', 'imam'),
    ('11111111-1111-4111-8111-111111111104', 'qari'),  ('11111111-1111-4111-8111-111111111104', 'hafiz'),
    ('11111111-1111-4111-8111-111111111105', 'maulana'),('11111111-1111-4111-8111-111111111105', 'alim'),
    ('11111111-1111-4111-8111-111111111105', 'teacher'),
    ('11111111-1111-4111-8111-111111111106', 'hafiz'), ('11111111-1111-4111-8111-111111111106', 'teacher'),
    ('11111111-1111-4111-8111-111111111107', 'alim'),  ('11111111-1111-4111-8111-111111111107', 'teacher'),
    ('11111111-1111-4111-8111-111111111108', 'hafiz')
  ) as v(id, title)
on conflict do nothing;

insert into public.scholar_languages (scholar_id, language_id, level)
select v.id::uuid, l.id, v.level::public.proficiency
  from (values
    ('11111111-1111-4111-8111-111111111101', 'ur', 'native'), ('11111111-1111-4111-8111-111111111101', 'ar', 'fluent'),
    ('11111111-1111-4111-8111-111111111101', 'hi', 'fluent'),
    ('11111111-1111-4111-8111-111111111102', 'ur', 'native'), ('11111111-1111-4111-8111-111111111102', 'en', 'fluent'),
    ('11111111-1111-4111-8111-111111111102', 'ar', 'fluent'),
    ('11111111-1111-4111-8111-111111111103', 'ur', 'native'), ('11111111-1111-4111-8111-111111111103', 'ar', 'native'),
    ('11111111-1111-4111-8111-111111111103', 'en', 'conversational'),
    ('11111111-1111-4111-8111-111111111104', 'ur', 'native'), ('11111111-1111-4111-8111-111111111104', 'ar', 'fluent'),
    ('11111111-1111-4111-8111-111111111104', 'mr', 'conversational'),
    ('11111111-1111-4111-8111-111111111105', 'ur', 'native'), ('11111111-1111-4111-8111-111111111105', 'ar', 'native'),
    ('11111111-1111-4111-8111-111111111105', 'hi', 'fluent'), ('11111111-1111-4111-8111-111111111105', 'en', 'fluent'),
    ('11111111-1111-4111-8111-111111111106', 'ur', 'native'), ('11111111-1111-4111-8111-111111111106', 'bn', 'native'),
    ('11111111-1111-4111-8111-111111111106', 'ar', 'conversational'),
    ('11111111-1111-4111-8111-111111111107', 'ur', 'native'), ('11111111-1111-4111-8111-111111111107', 'en', 'fluent'),
    ('11111111-1111-4111-8111-111111111107', 'ar', 'fluent'),
    ('11111111-1111-4111-8111-111111111108', 'ur', 'native'), ('11111111-1111-4111-8111-111111111108', 'hi', 'fluent')
  ) as v(id, code, level)
  join public.languages l on l.code = v.code
on conflict do nothing;

insert into public.scholar_services (scholar_id, service_id, mode, rate_min_minor, rate_max_minor, rate_period, teaches_gender)
select v.id::uuid, s.id, v.mode::public.teaching_mode, v.rmin, v.rmax,
       v.period::public.rate_period, v.teaches::public.teaches_gender_t
  from (values
    ('11111111-1111-4111-8111-111111111101', 'tarawih',        'offline', 2500000, 3000000, 'month', 'both'),
    ('11111111-1111-4111-8111-111111111101', 'imamat',         'offline', 1500000, 2000000, 'month', 'both'),
    ('11111111-1111-4111-8111-111111111101', 'hifz-revision',  'both',      60000,   90000, 'hour',  'male'),
    ('11111111-1111-4111-8111-111111111102', 'quran-teaching', 'online',    60000,   90000, 'hour',  'female'),
    ('11111111-1111-4111-8111-111111111102', 'tajweed',        'online',    70000,  100000, 'hour',  'female'),
    ('11111111-1111-4111-8111-111111111103', 'nikah',          'offline',  500000,  800000, 'event', 'both'),
    ('11111111-1111-4111-8111-111111111103', 'counselling',    'both',           0,       0, 'session','both'),
    ('11111111-1111-4111-8111-111111111103', 'khutbah',        'offline',  300000,  500000, 'event', 'both'),
    ('11111111-1111-4111-8111-111111111104', 'tarawih',        'offline', 3000000, 3500000, 'month', 'both'),
    ('11111111-1111-4111-8111-111111111104', 'tajweed',        'offline',   90000,  120000, 'hour',  'male'),
    ('11111111-1111-4111-8111-111111111105', 'arabic-teaching','both',      80000,  120000, 'hour',  'both'),
    ('11111111-1111-4111-8111-111111111105', 'islamic-studies','both',      80000,  120000, 'hour',  'both'),
    ('11111111-1111-4111-8111-111111111106', 'home-tuition',   'offline',  700000, 1000000, 'month', 'male'),
    ('11111111-1111-4111-8111-111111111106', 'quran-teaching', 'offline',   50000,   70000, 'hour',  'male'),
    ('11111111-1111-4111-8111-111111111107', 'islamic-studies','both',      70000,  100000, 'hour',  'female'),
    ('11111111-1111-4111-8111-111111111107', 'arabic-teaching','both',      70000,  100000, 'hour',  'female'),
    ('11111111-1111-4111-8111-111111111108', 'online-classes', 'online',    40000,   60000, 'hour',  'male')
  ) as v(id, slug, mode, rmin, rmax, period, teaches)
  join public.services s on s.slug = v.slug
on conflict do nothing;

insert into public.scholar_institutions (scholar_id, institution_id, institution_name, kind, credential, from_year, to_year)
select v.id::uuid, i.id, i.name, v.kind, v.credential, v.from_year, v.to_year
  from (values
    ('11111111-1111-4111-8111-111111111101', 'nadwatul-ulama',            'hifz',      'Hifz al-Qur’an',     2012, 2016),
    ('11111111-1111-4111-8111-111111111102', 'jamia-nizamia',             'hifz',      'Hifz al-Qur’an',     2014, 2018),
    ('11111111-1111-4111-8111-111111111103', 'darul-uloom-deoband',       'ifta',      'Ifta',               2008, 2012),
    ('11111111-1111-4111-8111-111111111104', 'al-jamiatul-ashrafia',      'qirat',     'Sab‘a Qira’at',      2010, 2014),
    ('11111111-1111-4111-8111-111111111105', 'darul-uloom-nadwatul-ulama','alimiyat',  'Alimiyat',           2002, 2008),
    ('11111111-1111-4111-8111-111111111106', 'mazahir-uloom',             'hifz',      'Hifz al-Qur’an',     2016, 2020),
    ('11111111-1111-4111-8111-111111111107', 'jamia-millia-islamia',      'degree',    'MA Islamic Studies', 2015, 2018),
    ('11111111-1111-4111-8111-111111111108', 'anjuman-hami-e-muslimeen',  'hifz',      'Hifz al-Qur’an',     2021, 2025)
  ) as v(id, inst_slug, kind, credential, from_year, to_year)
  join public.institutions i on i.slug = v.inst_slug
on conflict do nothing;

-- ─── One pending verification request ────────────────────────────────────────
-- Hafiz Rashid Alam is the seed's only `email_verified` scholar: he finished his
-- hifz last year, has submitted his certificate, and is waiting on a decision.
-- That is the ordinary state of the queue, and until this existed the queue was
-- **empty on every fresh clone** — which meant
-- `tests/e2e/04-admin-verification.spec.ts` self-skipped its most important
-- assertion (Approve is locked until the checklist is worked through) on every
-- run, silently, inside a green summary. A fixture that makes a test skip is a
-- fixture that deletes the test.
--
-- Deliberate properties, each of which another test depends on:
--   * the request is for '...1108', not '...1101'. Both `trust_rail.test.sql`
--     and `document_expiry.test.sql` take `(select id from scholars order by slug
--     limit 1)` — hafiz-bilal-ahmed — and insert their own request for it. The
--     `one_open_request_per_scholar` exclusion constraint would reject theirs if
--     the seed had already claimed that scholar.
--   * `expires_on` is NULL on both documents, and Rashid stays `email_verified`.
--     `expiring_verifications()` only looks at dated documents behind an
--     *approved* request, and `expire_stale_verifications()` only downgrades a
--     scholar who currently holds a badge — so this row cannot perturb
--     `document_expiry.test.sql`, which asserts the job downgrades exactly one.
--   * the storage objects genuinely do not exist. A signed URL will be issued
--     and the download will 404. Seeding bytes into the storage backend from SQL
--     is not possible, and a fake path is more honest than a fake file.
-- `documents` has no natural key, so re-running this file cannot rely on
-- `on conflict do nothing` the way the reference data above does.
insert into public.documents (owner_id, kind, storage_path, file_name, mime_type, size_bytes, issued_by, issued_on)
select '11111111-1111-4111-8111-111111111108'::uuid, v.kind::public.document_type,
       '11111111-1111-4111-8111-111111111108/' || v.file_name,
       v.file_name, 'application/pdf', v.size_bytes,
       'Anjuman Hami E Muslimeen', v.issued_on::date
  from (values
    ('hifz_certificate',  'hifz-certificate.pdf',  412000, '2025-04-18'),
    ('experience_letter', 'experience-letter.pdf',  96000, '2025-05-02')
  ) as v(kind, file_name, size_bytes, issued_on)
 where not exists (
   select 1 from public.documents
    where owner_id = '11111111-1111-4111-8111-111111111108'::uuid
      and kind = v.kind::public.document_type
 );

insert into public.verification_requests (scholar_id, requested_level, status, submitted_at)
select '11111111-1111-4111-8111-111111111108'::uuid, 'document_verified', 'pending',
       now() - interval '19 hours'   -- inside the 48h SLA, so the queue reads 'ok'
 where not exists (
   select 1 from public.verification_requests
    where scholar_id = '11111111-1111-4111-8111-111111111108'::uuid
      and status in ('pending', 'info_requested')
 );

insert into public.verification_request_documents (request_id, document_id)
select r.id, d.id
  from public.verification_requests r
  join public.documents d on d.owner_id = r.scholar_id
 where r.scholar_id = '11111111-1111-4111-8111-111111111108'::uuid
   and r.status = 'pending'
on conflict do nothing;

insert into public.availability_rules (scholar_id, weekday, starts_at, ends_at, mode)
select v.id::uuid, w.weekday, v.starts::time, v.ends::time, v.mode::public.teaching_mode
  from (values
    ('11111111-1111-4111-8111-111111111101', '17:00', '20:00', 'both'),
    ('11111111-1111-4111-8111-111111111102', '16:00', '21:00', 'online'),
    ('11111111-1111-4111-8111-111111111103', '10:00', '13:00', 'both'),
    ('11111111-1111-4111-8111-111111111104', '18:00', '21:00', 'offline'),
    ('11111111-1111-4111-8111-111111111105', '09:00', '12:00', 'both'),
    ('11111111-1111-4111-8111-111111111106', '15:00', '19:00', 'offline'),
    ('11111111-1111-4111-8111-111111111107', '10:00', '14:00', 'both'),
    ('11111111-1111-4111-8111-111111111108', '19:00', '22:00', 'online')
  ) as v(id, starts, ends, mode)
  cross join (values (1), (2), (3), (4), (5)) as w(weekday)
on conflict do nothing;

-- ─── Testimonials (homepage, admin-curated) ──────────────────────────────────
insert into public.testimonials (author_name, author_role, author_city, quote, rating, is_published, sort_order) values
  ('Abdul Rahman', 'Secretary, Masjid-e-Noor', 'Lucknow',
   'We needed a Hafiz for Tarawih three weeks before Ramadan. We shortlisted four on Noor, spoke to two, and confirmed one — all in a single evening. The certificates were already checked.', 5, true, 1),
  ('Aisha Siddiqua', 'Parent', 'Hyderabad',
   'Finding a female teacher for my daughter had been impossible through the usual channels. Being able to filter for it directly, and see that the credentials were verified, is what made me trust it.', 5, true, 2),
  ('Hafiz Imran', 'Qur’an teacher', 'Azamgarh',
   'I finished my hifz in a small town and had no way to be seen by anyone outside it. In two months I had students in three cities. No broker took a cut.', 5, true, 3)
on conflict do nothing;

-- Completion scores are derived, never hand-set.
update public.scholars s set completion_score = public.compute_completion_score(s.id);
