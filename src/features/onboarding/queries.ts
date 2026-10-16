import 'server-only';

import { typedNameOrEmpty } from '@/lib/auth/display-name';
import { createClient } from '@/lib/supabase/server';
import type { ScholarTitle, TimeOfDay } from '@/config/site';
import { STEPS, type StepSlug } from './steps';

/** Mirrors the fiqh_madhhab CHECK constraint in migration 0003. */
export type Madhhab = 'hanafi' | 'shafii' | 'maliki' | 'hanbali' | 'jafari' | 'zaidi' | 'other';

/**
 * The scholar's own draft.
 *
 * Never cached: this is per-user, mutable, and the whole point of the wizard is
 * that a save is visible on the next render. It always runs inside a Suspense
 * boundary (ADR-001).
 */
export type ScholarDraft = {
  exists: boolean;
  slug: string | null;
  status: 'draft' | 'listed' | 'unlisted' | 'suspended';
  completionScore: number;
  verificationLevel: string;

  fullName: string;
  /** Private: `profiles` is readable only by its owner and by staff, and no public
   *  function returns this column. */
  phone: string | null;
  addressLine: string | null;
  gender: 'male' | 'female' | null;
  maritalStatus: 'single' | 'married' | 'divorced' | 'widowed' | null;
  dateOfBirth: string | null;
  avatarUrl: string | null;
  timezone: string;

  titles: ScholarTitle[];
  yearsExperience: number | null;
  highestQualification: string | null;
  institutions: {
    institutionName: string;
    kind: string | null;
    credential: string | null;
    fromYear: number | null;
    toYear: number | null;
  }[];

  languages: string[];
  specializations: string[];
  maslak: string | null;
  madhhab: Madhhab | null;

  services: {
    serviceId: number;
    mode: 'online' | 'offline' | 'both';
    rateMin: number | null;
    rateMax: number | null;
    ratePeriod: 'hour' | 'session' | 'day' | 'month' | 'event';
    teachesGender: 'male' | 'female' | 'both';
  }[];

  cityId: number | null;
  cityName: string | null;
  canRelocate: boolean;
  teachesOnline: boolean;
  teachesOffline: boolean;
  travelRadiusKm: number | null;
  teachesGender: 'male' | 'female' | 'both';
  salaryMin: number | null;
  salaryMax: number | null;
  salaryPeriod: 'hour' | 'session' | 'day' | 'month' | 'event';

  availability: { weekday: number; startsAt: string; endsAt: string; mode: string }[];
  /** Coarse buckets — what the directory filters on. See migration 0033. */
  availableTimes: TimeOfDay[];
  doesImamat: boolean;

  documents: {
    id: string;
    kind: string;
    fileName: string | null;
    storagePath: string;
    sizeBytes: number | null;
    createdAt: string;
  }[];

  headline: string | null;
  bio: string | null;
  videoIntroUrl: string | null;
};

const fromMinor = (v: number | string | null): number | null =>
  v === null ? null : Math.round(Number(v)) / 100;

export async function getMyDraft(userId: string): Promise<ScholarDraft> {
  const supabase = await createClient();

  const [profileRes, scholarRes] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        'full_name, phone, address_line, gender, marital_status, date_of_birth, avatar_url, timezone',
      )
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('scholars')
      .select(
        'slug, status, completion_score, verification_level, years_experience, highest_qualification, maslak, fiqh_madhhab, city_id, can_relocate, teaches_online, teaches_offline, travel_radius_km, teaches_gender, salary_min_minor, salary_max_minor, salary_period, headline, bio, video_intro_url, does_imamat, available_times, cities(name)',
      )
      .eq('id', userId)
      .maybeSingle(),
  ]);

  const p = profileRes.data;
  const s = scholarRes.data;

  const [titles, languages, specializations, services, institutions, availability, documents] =
    await Promise.all([
      supabase.from('scholar_titles').select('title').eq('scholar_id', userId),
      supabase.from('scholar_languages').select('languages(code)').eq('scholar_id', userId),
      supabase.from('scholar_specializations').select('tag').eq('scholar_id', userId),
      supabase
        .from('scholar_services')
        .select('service_id, mode, rate_min_minor, rate_max_minor, rate_period, teaches_gender')
        .eq('scholar_id', userId),
      supabase
        .from('scholar_institutions')
        .select('institution_name, kind, credential, from_year, to_year')
        .eq('scholar_id', userId)
        .order('from_year', { ascending: false }),
      supabase
        .from('availability_rules')
        .select('weekday, starts_at, ends_at, mode')
        .eq('scholar_id', userId)
        .order('weekday'),
      supabase
        .from('documents')
        .select('id, kind, file_name, storage_path, size_bytes, created_at')
        .eq('owner_id', userId)
        .order('created_at', { ascending: false }),
    ]);

  return {
    exists: Boolean(s),
    slug: s?.slug ?? null,
    status: (s?.status ?? 'draft') as ScholarDraft['status'],
    completionScore: s?.completion_score ?? 0,
    verificationLevel: s?.verification_level ?? 'unverified',

    fullName: typedNameOrEmpty(p?.full_name),
    phone: p?.phone ?? null,
    addressLine: p?.address_line ?? null,
    gender: (p?.gender as 'male' | 'female' | null) ?? null,
    maritalStatus: (p?.marital_status as ScholarDraft['maritalStatus']) ?? null,
    dateOfBirth: p?.date_of_birth ?? null,
    avatarUrl: p?.avatar_url ?? null,
    timezone: p?.timezone ?? 'Asia/Kolkata',

    titles: (titles.data ?? []).map((t) => t.title as ScholarTitle),
    yearsExperience: s?.years_experience ?? null,
    highestQualification: s?.highest_qualification ?? null,
    institutions: (institutions.data ?? []).map((i) => ({
      institutionName: i.institution_name,
      kind: i.kind,
      credential: i.credential,
      fromYear: i.from_year,
      toYear: i.to_year,
    })),

    languages: (languages.data ?? []).map((l) => l.languages?.code ?? '').filter(Boolean),
    specializations: (specializations.data ?? []).map((t) => t.tag),
    maslak: s?.maslak ?? null,
    madhhab: (s?.fiqh_madhhab as Madhhab | null) ?? null,

    services: (services.data ?? []).map((v) => ({
      serviceId: v.service_id,
      mode: v.mode as 'online' | 'offline' | 'both',
      rateMin: fromMinor(v.rate_min_minor),
      rateMax: fromMinor(v.rate_max_minor),
      ratePeriod: v.rate_period as ScholarDraft['salaryPeriod'],
      teachesGender: v.teaches_gender as 'male' | 'female' | 'both',
    })),

    cityId: s?.city_id ?? null,
    cityName: s?.cities?.name ?? null,
    canRelocate: s?.can_relocate ?? false,
    teachesOnline: s?.teaches_online ?? false,
    teachesOffline: s?.teaches_offline ?? true,
    travelRadiusKm: s?.travel_radius_km ?? null,
    teachesGender: (s?.teaches_gender as 'male' | 'female' | 'both') ?? 'both',
    salaryMin: fromMinor(s?.salary_min_minor ?? null),
    salaryMax: fromMinor(s?.salary_max_minor ?? null),
    salaryPeriod: (s?.salary_period as ScholarDraft['salaryPeriod']) ?? 'month',

    availability: (availability.data ?? []).map((a) => ({
      weekday: a.weekday,
      startsAt: String(a.starts_at).slice(0, 5),
      endsAt: String(a.ends_at).slice(0, 5),
      mode: a.mode,
    })),
    availableTimes: (s?.available_times ?? []) as TimeOfDay[],
    doesImamat: s?.does_imamat ?? false,

    documents: (documents.data ?? []).map((d) => ({
      id: d.id,
      kind: d.kind,
      fileName: d.file_name,
      storagePath: d.storage_path,
      sizeBytes: d.size_bytes,
      createdAt: d.created_at,
    })),

    headline: s?.headline ?? null,
    bio: s?.bio ?? null,
    videoIntroUrl: s?.video_intro_url ?? null,
  };
}

/** Which steps have enough in them to count as done. */
export function stepCompletion(draft: ScholarDraft): Record<StepSlug, boolean> {
  return {
    identity: Boolean(draft.fullName && draft.avatarUrl),
    credentials: draft.titles.length > 0 && draft.institutions.length > 0,
    expertise: draft.languages.length > 0,
    services: draft.services.length > 0,
    location: Boolean(draft.cityId) && (draft.teachesOnline || draft.teachesOffline),
    // Either form counts, matching `compute_completion_score` (migration 0033).
    // If this disagreed with the database the meter would say a step was
    // incomplete while the score it displays had already credited it.
    availability: draft.availability.length > 0 || draft.availableTimes.length > 0,
    documents: draft.documents.length > 0,
    bio: Boolean(draft.headline && (draft.bio?.length ?? 0) >= 200),
  };
}

/** Where "Resume" should land — the first gap, or the last step if none. */
export function firstIncompleteStep(draft: ScholarDraft): StepSlug {
  const done = stepCompletion(draft);
  return STEPS.find((s) => !done[s.slug])?.slug ?? STEPS[STEPS.length - 1]!.slug;
}

/**
 * The single highest-value thing to do next.
 *
 * One action, not a checklist of nine: a 12%-value action converts, a wall of
 * tasks does not (docs/10 §1).
 */
export function nextBestAction(
  draft: ScholarDraft,
): { step: StepSlug; label: string; gain: number } | null {
  const done = stepCompletion(draft);
  const pending = STEPS.filter((s) => !done[s.slug]);
  if (pending.length === 0) return null;

  const best = pending.reduce((a, b) => (b.weight > a.weight ? b : a));
  return { step: best.slug, label: best.title, gain: best.weight };
}
