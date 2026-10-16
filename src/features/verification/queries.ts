import 'server-only';

import { createClient } from '@/lib/supabase/server';

export type QueueItem = {
  requestId: string;
  scholarId: string;
  slug: string;
  fullName: string;
  requestedLevel: string;
  currentLevel: string;
  status: string;
  submittedAt: string;
  documentCount: number;
  accountAgeDays: number;
  knownInstitution: boolean;
  hoursWaiting: number;
};

/** SLA colour-coding. Queue depth is a staffing decision, so it must be visible. */
export function slaBand(hours: number): 'ok' | 'warn' | 'late' {
  if (hours >= 72) return 'late';
  if (hours >= 48) return 'warn';
  return 'ok';
}

export async function getVerificationQueue(): Promise<QueueItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('verification_queue');

  if (error) {
    console.error('[getVerificationQueue]', error.message);
    return [];
  }

  return (data ?? []).map((r) => ({
    requestId: r.request_id,
    scholarId: r.scholar_id,
    slug: r.slug,
    fullName: r.full_name,
    requestedLevel: r.requested_level,
    currentLevel: r.current_level,
    status: r.status,
    submittedAt: r.submitted_at,
    documentCount: Number(r.document_count),
    accountAgeDays: r.account_age_days,
    knownInstitution: r.known_institution,
    hoursWaiting: Number(r.hours_waiting),
  }));
}

export type ExpiringVerification = {
  scholarId: string;
  slug: string;
  fullName: string;
  currentLevel: string;
  earliestExpiry: string;
  daysRemaining: number;
  expiredCount: number;
  datedDocumentCount: number;
};

/**
 * Verifications whose paperwork is about to lapse, or already has.
 *
 * The same SQL function the nightly job reads, so the queue staff see and the
 * set the job acts on cannot drift apart. Staff-gated inside the function via
 * `is_staff()` — this call adds no rule of its own.
 */
export async function getExpiringVerifications(withinDays = 45): Promise<ExpiringVerification[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('expiring_verifications', {
    p_within_days: withinDays,
  });

  if (error) {
    console.error('[getExpiringVerifications]', error.message);
    return [];
  }

  return (data ?? []).map((r) => ({
    scholarId: r.scholar_id,
    slug: r.slug,
    fullName: r.full_name,
    currentLevel: r.current_level,
    earliestExpiry: r.earliest_expiry,
    daysRemaining: r.days_remaining,
    expiredCount: r.expired_count,
    datedDocumentCount: r.dated_document_count,
  }));
}

export type RequestDetail = {
  requestId: string;
  scholarId: string;
  slug: string;
  fullName: string;
  status: string;
  submittedAt: string;
  currentLevel: string;
  requestedLevel: string;
  headline: string | null;
  cityName: string | null;
  titles: string[];
  institutions: {
    name: string;
    credential: string | null;
    fromYear: number | null;
    toYear: number | null;
    knownInstitution: boolean;
  }[];
  documents: { id: string; kind: string; fileName: string | null; sizeBytes: number | null }[];
  /** Signals an adjudicator would otherwise have to hunt for (docs/10 §3). */
  signals: { duplicatePhone: boolean; accountAgeDays: number; priorDecisions: number };
};

export async function getRequestDetail(requestId: string): Promise<RequestDetail | null> {
  const supabase = await createClient();

  const { data: request } = await supabase
    .from('verification_requests')
    .select('id, scholar_id, status, submitted_at, requested_level')
    .eq('id', requestId)
    .maybeSingle();

  if (!request) return null;

  const [scholarRes, titlesRes, instRes, docsRes, priorRes] = await Promise.all([
    supabase
      .from('scholars')
      // `!scholars_id_fkey` is load-bearing. `scholars` and `profiles` are joined
      // twice — the one-to-one `scholars.id → profiles.id`, and many-to-many
      // through `bookmarks` — so a bare `profiles(...)` is ambiguous and
      // PostgREST rejects the whole query (PGRST201). That error was never read,
      // so the scholar resolved to null and the review page showed "Unknown",
      // an empty slug, no city, a zero account age and — silently — no
      // duplicate-phone check at all.
      .select(
        'slug, headline, verification_level, profiles!scholars_id_fkey(full_name, phone, created_at), cities(name)',
      )
      .eq('id', request.scholar_id)
      .maybeSingle(),
    supabase.from('scholar_titles').select('title').eq('scholar_id', request.scholar_id),
    supabase
      .from('scholar_institutions')
      .select('institution_name, credential, from_year, to_year, institutions(is_verified)')
      .eq('scholar_id', request.scholar_id),
    supabase
      .from('verification_request_documents')
      .select('documents(id, kind, file_name, size_bytes)')
      .eq('request_id', requestId),
    supabase
      .from('verification_requests')
      .select('id', { count: 'exact', head: true })
      .eq('scholar_id', request.scholar_id)
      .neq('id', requestId),
  ]);

  if (scholarRes.error) {
    // Logged rather than thrown: the request and its documents are still worth
    // showing, but a broken read here must never again fail silently.
    console.error('[getRequestDetail]', scholarRes.error.message);
  }

  const scholar = scholarRes.data;
  const phone = scholar?.profiles?.phone ?? null;

  // A phone shared with another account is not proof of anything, but it is the
  // single most useful signal for spotting duplicate or resold profiles.
  let duplicatePhone = false;
  if (phone) {
    const { count } = await supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('phone', phone)
      .neq('id', request.scholar_id);
    duplicatePhone = (count ?? 0) > 0;
  }

  const createdAt = scholar?.profiles?.created_at;
  const accountAgeDays = createdAt
    ? Math.floor((Date.now() - new Date(createdAt).getTime()) / 86_400_000)
    : 0;

  return {
    requestId: request.id,
    scholarId: request.scholar_id,
    slug: scholar?.slug ?? '',
    fullName: scholar?.profiles?.full_name ?? 'Unknown',
    status: request.status,
    submittedAt: request.submitted_at,
    currentLevel: scholar?.verification_level ?? 'unverified',
    requestedLevel: request.requested_level,
    headline: scholar?.headline ?? null,
    cityName: scholar?.cities?.name ?? null,
    titles: (titlesRes.data ?? []).map((t) => t.title),
    institutions: (instRes.data ?? []).map((i) => ({
      name: i.institution_name,
      credential: i.credential,
      fromYear: i.from_year,
      toYear: i.to_year,
      knownInstitution: i.institutions?.is_verified ?? false,
    })),
    documents: (docsRes.data ?? [])
      .map((d) => d.documents)
      .filter((d): d is NonNullable<typeof d> => d !== null)
      .map((d) => ({
        id: d.id,
        kind: d.kind,
        fileName: d.file_name,
        sizeBytes: d.size_bytes,
      })),
    signals: {
      duplicatePhone,
      accountAgeDays,
      priorDecisions: priorRes.count ?? 0,
    },
  };
}

export type MyVerification = {
  /** The latest request, needed to withdraw it. Null when none was ever made. */
  requestId: string | null;
  status: string | null;
  submittedAt: string | null;
  reason: string | null;
  reasonCode: string | null;
  level: string;
  documentCount: number;
};

export async function getMyVerification(userId: string): Promise<MyVerification> {
  const supabase = await createClient();

  const [{ data: request }, { data: scholar }, { count }] = await Promise.all([
    supabase
      .from('verification_requests')
      .select('id, status, submitted_at, decision_reason, reason_code')
      .eq('scholar_id', userId)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from('scholars').select('verification_level').eq('id', userId).maybeSingle(),
    supabase.from('documents').select('id', { count: 'exact', head: true }).eq('owner_id', userId),
  ]);

  return {
    requestId: request?.id ?? null,
    status: request?.status ?? null,
    submittedAt: request?.submitted_at ?? null,
    // `reviewer_notes` is deliberately NOT selected — it is staff-only.
    reason: request?.decision_reason ?? null,
    reasonCode: request?.reason_code ?? null,
    level: scholar?.verification_level ?? 'unverified',
    documentCount: count ?? 0,
  };
}
