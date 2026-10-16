import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { ScholarSummary } from './types';

/**
 * Saved profiles.
 *
 * The `bookmarks` table has existed since migration 0005 with a correct RLS
 * policy and a grant, and until now nothing in the product referenced it — the
 * feature was in the schema and nowhere else.
 *
 * Reads go through `scholars` rather than `search_scholars()`: the RPC pages and
 * ranks, and a saved list wants neither. `scholars` has a public read policy for
 * listed rows, and the name comes from `profiles`… which is readable only by its
 * owner and by staff (`profiles_select_self`, migration 0006 — self **plus** staff,
 * not self-only). A seeker is neither, so the name is the one thing that cannot be
 * joined here — see below.
 */

type Row = {
  scholar_id: string;
  created_at: string;
  scholars: {
    slug: string;
    headline: string | null;
    years_experience: number | null;
    rating_avg: number;
    rating_count: number;
    verification_level: string;
    teaches_online: boolean;
    teaches_offline: boolean;
    verified_at: string | null;
    salary_min_minor: number | string | null;
    salary_max_minor: number | string | null;
    salary_currency: string;
    salary_period: string;
    status: string;
    cities: { name: string } | null;
    states: { name: string } | null;
    scholar_titles: { title: string }[];
  } | null;
};

export type SavedScholar = ScholarSummary & { savedAt: string };

const toNum = (v: number | string | null): number | null =>
  v === null ? null : Math.round(Number(v));

export async function getSavedScholars(userId: string): Promise<SavedScholar[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('bookmarks')
    .select(
      `scholar_id, created_at,
       scholars(
         slug, headline, years_experience, rating_avg, rating_count, verification_level,
         teaches_online, teaches_offline, verified_at,
         salary_min_minor, salary_max_minor, salary_currency, salary_period, status,
         cities(name), states(name), scholar_titles(title)
       )`,
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[getSavedScholars]', error.message);
    return [];
  }

  const rows = (data as unknown as Row[]).filter(
    // A scholar who has unlisted or been suspended since being saved should not
    // appear as a live card. The bookmark row survives — if they relist, the
    // save comes back rather than having been silently deleted.
    (r) => r.scholars !== null && r.scholars.status === 'listed',
  );

  if (rows.length === 0) return [];

  // Names come from the public profile RPC, one call per saved scholar, because
  // `profiles` is owner-and-staff-only and an embed would resolve to null. The list is
  // capped by how many a person actually saves, so this stays a handful of
  // round trips rather than a page-size problem.
  const names = new Map<string, string>();
  await Promise.all(
    rows.map(async (r) => {
      const { data: profile } = await supabase.rpc('scholar_public_profile', {
        p_slug: r.scholars!.slug,
      });
      const full = profile?.[0]?.full_name;
      if (full) names.set(r.scholar_id, full);
    }),
  );

  return rows.map((r) => {
    const s = r.scholars!;
    return {
      id: r.scholar_id,
      slug: s.slug,
      fullName: names.get(r.scholar_id) ?? 'Scholar',
      avatarUrl: null,
      headline: s.headline,
      cityName: s.cities?.name ?? null,
      stateName: s.states?.name ?? null,
      titles: s.scholar_titles.map((t) => t.title) as ScholarSummary['titles'],
      languages: [],
      yearsExperience: s.years_experience,
      ratingAvg: Number(s.rating_avg),
      ratingCount: s.rating_count,
      verificationLevel: s.verification_level as ScholarSummary['verificationLevel'],
      verifiedAt: s.verified_at,
      teachesOnline: s.teaches_online,
      teachesOffline: s.teaches_offline,
      salaryMinMinor: toNum(s.salary_min_minor),
      salaryMaxMinor: toNum(s.salary_max_minor),
      salaryCurrency: s.salary_currency,
      salaryPeriod: s.salary_period as ScholarSummary['salaryPeriod'],
      isFeatured: false,
      savedAt: r.created_at,
    };
  });
}

/** Which of these scholars the caller has saved — powers the toggle's state. */
export async function getBookmarkedIds(userId: string, scholarIds: string[]): Promise<Set<string>> {
  if (scholarIds.length === 0) return new Set();

  const supabase = await createClient();
  const { data } = await supabase
    .from('bookmarks')
    .select('scholar_id')
    .eq('user_id', userId)
    .in('scholar_id', scholarIds);

  return new Set((data ?? []).map((b) => b.scholar_id));
}

export async function isBookmarked(userId: string, scholarId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('bookmarks')
    .select('scholar_id')
    .eq('user_id', userId)
    .eq('scholar_id', scholarId)
    .maybeSingle();
  return Boolean(data);
}
