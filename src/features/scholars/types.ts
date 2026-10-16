import type { RatePeriod } from '@/lib/format/money';
import type { ScholarTitle, VerificationLevel } from '@/config/site';

/**
 * View-model for a scholar in any list context. Mirrors the column list of the
 * `search_scholars()` RPC (docs/04 §10) so the mapping stays one-to-one.
 *
 * Components take this, never a raw DB row (docs/07 reuse rule 2).
 *
 * Note what is absent: phone and email. Contact details are gated until a
 * booking is accepted (PRD TS-1), so they must not exist in a type that a list
 * component could accidentally render.
 */
export type ScholarSummary = {
  id: string;
  slug: string;
  fullName: string;
  avatarUrl: string | null;
  headline: string | null;
  cityName: string | null;
  stateName: string | null;
  titles: ScholarTitle[];
  languages: string[];
  yearsExperience: number | null;
  ratingAvg: number;
  ratingCount: number;
  verificationLevel: VerificationLevel;
  verifiedAt: string | null;
  teachesOnline: boolean;
  teachesOffline: boolean;
  salaryMinMinor: number | null;
  salaryMaxMinor: number | null;
  salaryCurrency: string;
  salaryPeriod: RatePeriod;
  isFeatured: boolean;
};

export type CitySummary = {
  id: number;
  name: string;
  stateName: string;
  countrySlug: string;
  stateSlug: string;
  slug: string;
  scholarCount: number;
};

export type PlatformStats = {
  verifiedScholars: number;
  cities: number;
  services: number;
  languages: number;
  /** 0 when nothing has been reviewed yet. Callers must not render "0.0★". */
  averageRating: number;
  ratedScholars: number;
};

export type Testimonial = {
  id: string;
  quote: string;
  authorName: string;
  authorRole: string;
  authorCity: string;
  rating: number;
};
