-- ═════════════════════════════════════════════════════════════════════════════
-- Public taxonomy: the `[category]` segment  (docs/02 C16)
--
-- `/[country]/[state]/[city]/[category]` accepts **one** slug that may be either a
-- religious title (`hafiz`, `mufti`, …) or a service (`quran-teaching`,
-- `tarawih`, …). `features/search/categories.ts` resolves titles first.
--
-- That is only safe while the two namespaces are disjoint. Add a service with
-- slug `imam` and every `/…/imam` page in the country silently changes meaning:
-- the URL keeps working, the heading keeps reading "Imam in Lucknow", and the
-- results become "scholars offering the Imam service" instead of "scholars
-- holding the Imam title" — with no error anywhere and nothing in review to catch
-- it, because the collision is between a TypeScript constant and a database row.
--
-- So it is asserted here, where a migration that introduces the collision fails
-- the build. The title list is duplicated from `config/site.ts` on purpose: the
-- point of the test is that the two copies must agree, and reading the same
-- source twice would prove nothing.
-- ═════════════════════════════════════════════════════════════════════════════
begin;
create extension if not exists pgtap with schema extensions;

select plan(7);

create or replace function pg_temp.scholar_titles() returns setof text
language sql immutable as $$
  -- SCHOLAR_TITLES in src/config/site.ts, plus the enum the column is declared
  -- against, so a title added in SQL is covered even before it reaches the config.
  select unnest(array['hafiz','qari','alim','maulana','mufti','imam','teacher'])
  union
  select unnest(enum_range(null::public.scholar_title))::text;
$$;

-- ─── Guard the guard ─────────────────────────────────────────────────────────
select cmp_ok(
  (select count(*)::int from pg_temp.scholar_titles()), '>=', 7,
  'the title vocabulary is non-trivial, so the disjointness check below means something'
);

select cmp_ok(
  (select count(*)::int from public.services where is_active), '>=', 10,
  'the service catalogue is non-trivial, so the disjointness check below means something'
);

-- ─── The invariant ───────────────────────────────────────────────────────────
select is_empty(
  $$ select s.slug from public.services s
      where s.slug in (select * from pg_temp.scholar_titles()) $$,
  'no service slug collides with a scholar title — the [category] segment stays unambiguous'
);

-- Reserved words that would collide with the *route*, not with the other
-- namespace: a service slug of `resume` would shadow nothing here but a city
-- called `scholars` would, and the same class of mistake is one migration away.
select is_empty(
  $$ select s.slug from public.services s
      where s.slug in ('scholars','resume','sitemap.xml','robots.txt','opengraph-image') $$,
  'no service slug collides with a reserved path segment'
);

select is_empty(
  $$ select c.slug from public.cities c
      where c.slug in ('scholars','about','contact','login','join','admin','dashboard') $$,
  'no city slug collides with a top-level route'
);

-- ─── The category filter really filters ──────────────────────────────────────
-- The page is only honest if `search_scholars` narrows on these arguments. A
-- silently ignored filter would render every scholar in the city under a category
-- heading, which is the worst outcome available: confidently wrong.
select cmp_ok(
  (select count(*)::int from public.search_scholars(p_titles := array['hafiz']::public.scholar_title[])),
  '<',
  (select count(*)::int from public.search_scholars(p_limit := 48)),
  'filtering by title returns fewer scholars than filtering by nothing'
);

select is_empty(
  $$ select sc.id
       from public.search_scholars(p_titles := array['hafiz']::public.scholar_title[]) sc
      where not exists (
        select 1 from public.scholar_titles t
         where t.scholar_id = sc.id and t.title = 'hafiz'
      ) $$,
  'every scholar returned for a title actually holds that title'
);

select * from finish();
rollback;
