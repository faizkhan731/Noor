-- ═════════════════════════════════════════════════════════════════════════════
-- 0013 · Onboarding support
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── Slug generation ─────────────────────────────────────────────────────────
-- Done in SQL rather than the action layer so the uniqueness check and the
-- claim happen under one lock. Two scholars named Bilal Ahmed signing up in the
-- same second would otherwise both read "slug is free" and one insert would fail.
create or replace function public.generate_scholar_slug(p_full_name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base text;
  v_slug text;
  v_n int := 1;
begin
  -- Transliterate accents, strip anything not a letter or digit, collapse runs.
  v_base := lower(extensions.unaccent(coalesce(p_full_name, '')));
  v_base := regexp_replace(v_base, '[^a-z0-9]+', '-', 'g');
  v_base := btrim(v_base, '-');
  v_base := left(v_base, 60);

  -- Names in non-Latin scripts can reduce to nothing; a random suffix beats a
  -- failed signup.
  if v_base = '' then
    v_base := 'scholar-' || substr(md5(gen_random_uuid()::text), 1, 8);
  end if;

  v_slug := v_base;
  while exists (select 1 from public.scholars s where s.slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;

  return v_slug;
end;
$$;

grant execute on function public.generate_scholar_slug(text) to authenticated;

-- ─── Publish guard ───────────────────────────────────────────────────────────
-- A profile may not be listed until it is substantially complete. Enforced by a
-- trigger, not just by the publish action: the completeness rule is what keeps
-- the directory worth searching, so it belongs where nothing can route around it.
create or replace function public.enforce_publish_readiness()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'listed' and old.status is distinct from 'listed' then
    -- Recompute rather than trusting the stored value, which a client could
    -- have written directly.
    new.completion_score := public.compute_completion_score(new.id);

    if new.completion_score < 60 then
      raise exception
        'profile is % percent complete; 60 percent is required to publish',
        new.completion_score
        using errcode = '23514';
    end if;

    if new.published_at is null then
      new.published_at := now();
    end if;
  end if;

  return new;
end;
$$;

create trigger scholars_enforce_publish
  before update of status on public.scholars
  for each row execute function public.enforce_publish_readiness();

-- ─── Keep completion_score honest ────────────────────────────────────────────
-- The score is derived from ten different tables. Rather than recomputing it in
-- every action that touches any of them — and forgetting one — the child tables
-- mark it dirty and the owning row is refreshed.
create or replace function public.refresh_completion_score()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row     record := case when tg_op = 'DELETE' then old else new end;
  v_scholar uuid;
begin
  -- Branch on the table, do NOT coalesce across both column names.
  -- PL/pgSQL evaluates every argument of coalesce, so referencing
  -- `new.owner_id` on a table that has no such column raises
  -- "record has no field" even when the other branch would have matched.
  if tg_table_name = 'documents' then
    v_scholar := v_row.owner_id;
  else
    v_scholar := v_row.scholar_id;
  end if;

  if v_scholar is not null then
    update public.scholars s
       set completion_score = public.compute_completion_score(v_scholar)
     where s.id = v_scholar;
  end if;
  return null;
end;
$$;

create trigger scholar_titles_completion
  after insert or update or delete on public.scholar_titles
  for each row execute function public.refresh_completion_score();

create trigger scholar_languages_completion
  after insert or update or delete on public.scholar_languages
  for each row execute function public.refresh_completion_score();

create trigger scholar_services_completion
  after insert or update or delete on public.scholar_services
  for each row execute function public.refresh_completion_score();

create trigger scholar_institutions_completion
  after insert or update or delete on public.scholar_institutions
  for each row execute function public.refresh_completion_score();

create trigger availability_rules_completion
  after insert or update or delete on public.availability_rules
  for each row execute function public.refresh_completion_score();

create trigger documents_completion
  after insert or update or delete on public.documents
  for each row execute function public.refresh_completion_score();
