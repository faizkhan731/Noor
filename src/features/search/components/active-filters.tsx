import Link from 'next/link';
import { X } from 'lucide-react';

import { SCHOLAR_TITLES, TIMES_OF_DAY } from '@/config/site';
import { cn } from '@/lib/utils/cn';
import type { Catalogue, ResolvedLocationSearch } from '../queries';
import {
  BUDGET_OPTIONS,
  budgetValue,
  buildUrl,
  clearAllHref,
  countActiveFilters,
  type SearchFilters,
} from '../search-params';

const TITLE_LABEL = new Map(SCHOLAR_TITLES.map((t) => [t.value, t.label]));
const TIME_LABEL = new Map<string, string>(TIMES_OF_DAY.map((t) => [t.value, t.label]));
const BUDGET_LABEL = new Map(BUDGET_OPTIONS.map((o) => [o.value, o.label]));

type Chip = { key: string; label: string; href: string };

/** "deobandi" → "Deobandi", "ahl-e-hadith" → "Ahl-e-Hadith". Self-declared values are free text. */
function titleCase(value: string): string {
  return value.replace(
    /(^|[\s-])(\p{L})/gu,
    (_, sep: string, ch: string) => sep + ch.toUpperCase(),
  );
}

const TEACHES_LABEL: Record<NonNullable<SearchFilters['teaches']>, string> = {
  female: 'Teaches girls & women',
  male: 'Teaches boys & men',
  both: 'Teaches both',
};

/**
 * Every applied filter, each removable in one click.
 *
 * Without this, a user who has narrowed to zero results has no idea which of
 * eight filters caused it — and the only recovery is "Clear all", which throws
 * away the seven that were fine.
 */
export function ActiveFilters({
  resolved,
  catalogue,
}: {
  resolved: ResolvedLocationSearch;
  catalogue: Catalogue;
}) {
  const { filters, city, state, stateFromCityText } = resolved;
  if (countActiveFilters(filters) === 0) return null;

  const drop = (patch: Partial<SearchFilters>) =>
    buildUrl('/scholars', { ...filters, ...patch, page: 1 });

  const chips: Chip[] = [];

  if (filters.q) {
    chips.push({ key: 'q', label: `“${filters.q}”`, href: drop({ q: undefined }) });
  }
  if (city) {
    chips.push({ key: 'city', label: city.name, href: drop({ city: undefined }) });
  }
  if (state) {
    // A state typed into the city field is removed by clearing that field; one
    // from `?state=` by clearing that key. Either way the chip removes what the
    // visitor sees it standing for.
    chips.push({
      key: 'state',
      label: state.name,
      href: drop(stateFromCityText ? { city: undefined } : { state: undefined }),
    });
  }
  if (filters.verified) {
    chips.push({ key: 'verified', label: 'Sanad Verified', href: drop({ verified: false }) });
  }
  if (filters.imamat) {
    chips.push({ key: 'imamat', label: 'Does Imamat', href: drop({ imamat: false }) });
  }
  for (const t of filters.times) {
    chips.push({
      key: `time-${t}`,
      label: TIME_LABEL.get(t) ?? t,
      href: drop({ times: filters.times.filter((x) => x !== t) }),
    });
  }
  for (const t of filters.titles) {
    chips.push({
      key: `title-${t}`,
      label: TITLE_LABEL.get(t) ?? t,
      href: drop({ titles: filters.titles.filter((x) => x !== t) }),
    });
  }
  for (const s of filters.services) {
    chips.push({
      key: `service-${s}`,
      label: catalogue.services.find((x) => x.slug === s)?.name ?? s,
      href: drop({ services: filters.services.filter((x) => x !== s) }),
    });
  }
  for (const l of filters.languages) {
    chips.push({
      key: `lang-${l}`,
      label: catalogue.languages.find((x) => x.code === l)?.name ?? l,
      href: drop({ languages: filters.languages.filter((x) => x !== l) }),
    });
  }
  if (filters.teaches) {
    chips.push({
      key: 'teaches',
      label: TEACHES_LABEL[filters.teaches],
      href: drop({ teaches: undefined }),
    });
  }
  if (filters.mode) {
    chips.push({
      key: 'mode',
      label: filters.mode === 'online' ? 'Teaches online' : 'Teaches in person',
      href: drop({ mode: undefined }),
    });
  }
  if (filters.experience) {
    chips.push({
      key: 'exp',
      label: `${filters.experience}+ years`,
      href: drop({ experience: undefined }),
    });
  }
  if (filters.maxRate && filters.ratePeriod) {
    chips.push({
      key: 'budget',
      label: BUDGET_LABEL.get(budgetValue(filters)) ?? 'Budget',
      href: drop({ maxRate: undefined, ratePeriod: undefined }),
    });
  }
  if (filters.minRating) {
    chips.push({
      key: 'rating',
      label: `${filters.minRating}★ and above`,
      href: drop({ minRating: undefined }),
    });
  }
  // Maslak and madhhab are filters only — never ranking inputs (PRD TS-4) — and,
  // like every other filter, a visitor must be able to see that one is applied.
  if (filters.maslak) {
    chips.push({
      key: 'maslak',
      label: `Maslak: ${titleCase(filters.maslak)}`,
      href: drop({ maslak: undefined }),
    });
  }
  if (filters.madhhab) {
    chips.push({
      key: 'madhhab',
      label: titleCase(filters.madhhab),
      href: drop({ madhhab: undefined }),
    });
  }

  // Everything counted was a value that matched nothing — `UnmatchedNotice`
  // speaks for those, and an "Applied" row with no chips would claim otherwise.
  if (chips.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="me-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Applied
      </span>
      <ul className="contents">
        {chips.map((chip) => (
          <li key={chip.key}>
            <Link
              href={chip.href}
              scroll={false}
              className={cn(
                'group inline-flex h-10 items-center gap-2 rounded-full border py-1 ps-4 pe-2 text-sm font-medium',
                'border-primary/25 bg-primary-subtle text-primary-subtle-foreground',
                'transition-colors hover:border-[var(--color-danger)]/40',
              )}
            >
              {chip.label}
              <span className="grid size-6 place-items-center rounded-full bg-surface/70 transition-colors group-hover:bg-surface">
                <X className="size-3 group-hover:text-[var(--danger-text)]" aria-hidden="true" />
              </span>
              <span className="sr-only">Remove filter</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href={clearAllHref(filters)}
        scroll={false}
        className="ms-1 inline-flex min-h-10 items-center text-sm font-medium text-primary underline underline-offset-4"
      >
        Clear all
      </Link>
    </div>
  );
}
